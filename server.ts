import crypto from 'crypto';
import fs from 'fs';
import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { buildSeedDataset, ORG_ID } from './src/data/seedData';
import {
  ALL_PERMISSIONS,
  DEFAULT_DASHBOARD_WIDGETS,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_DELEGATION_RANK,
  type Activity,
  type Contract,
  type DailyReport,
  type DocumentRecord,
  type Employee,
  type EventRecord,
  type ImportBatch,
  type Invoice,
  type InvoicePayment,
  type LookupItem,
  type MeetingRecord,
  type NotificationItem,
  type PermissionKey,
  type Project,
  type SystemSetting,
  type UserProfile,
  type UserRole,
} from './src/types/models';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, process.env.DATA_DIR?.trim() || 'data');
const STORE_FILE = path.join(DATA_DIR, 'jaraqeh-store.json');
const BOOTSTRAP_ADMIN_EMAIL = 'kheiri.saeed@gmail.com';
const TELEGRAM_TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{20,80}$/;
const TELEGRAM_CHAT_ID_RE = /^-?\d{4,20}$/;
const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;

// Ephemeral HMAC signing key (uses env var if configured, otherwise random 32-byte key in memory)
const SESSION_SIGNING_KEY = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

// Load Firebase projectId from provisioned config for RS256 ID token verification
let FIREBASE_PROJECT_ID = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
    FIREBASE_PROJECT_ID = parsed.projectId || '';
  }
} catch {
  FIREBASE_PROJECT_ID = '';
}

interface StoredCredential {
  username: string;
  salt: string;
  hash: string;
  employeeId: string;
  fullName: string;
  role: UserRole;
  internalUnitId: string;
  delegationRank: number;
  permissions: PermissionKey[];
  isActive: boolean;
  updatedAt: string;
  orgId: string;
}

interface VerifiedSession {
  uid: string;
  email: string;
  username: string;
  displayName: string;
  role: UserRole;
  delegationRank: number;
  permissions: PermissionKey[];
  employeeId: string;
  internalUnitId: string;
  authMode: 'google' | 'local';
}

interface AuthedRequest extends Request {
  authSession?: VerifiedSession;
}

// Server-side in-memory credential store (salted scrypt hashes only)
const credentialStore = new Map<string, StoredCredential>();

// Server-side in-memory workspace mirror (kept in sync with Firestore when Google admin is active,
// and serves authenticated local username/password users with full RBAC enforcement)
interface WorkspaceState {
  lookups: LookupItem[];
  employees: Employee[];
  contracts: Contract[];
  projects: Project[];
  activities: Activity[];
  invoices: Invoice[];
  invoicePayments: InvoicePayment[];
  importBatches: ImportBatch[];
  dailyReports: DailyReport[];
  documents: DocumentRecord[];
  meetings: MeetingRecord[];
  events: EventRecord[];
  notifications: NotificationItem[];
  systemSettings: SystemSetting;
  dashboardWidgetsByUid: Record<string, string[]>;
}

const initialSeed = buildSeedDataset('local_admin');
const workspaceState: WorkspaceState = {
  ...initialSeed,
  systemSettings: {
    id: 'seed_v1',
    settingKey: 'seed_v1',
    seeded: true,
    telegramEnabled: false,
    telegramChatId: '',
    telegramNotifyTasks: true,
    telegramNotifyPayments: true,
    telegramNotifyChecklists: true,
    lastTestResult: '',
    updatedAt: new Date().toISOString(),
    orgId: ORG_ID,
  },
  dashboardWidgetsByUid: {},
};

// Load persisted local store on startup (for standalone non-Docker servers)
function loadPersistedState(): void {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as {
      credentials?: StoredCredential[];
      workspaceState?: Partial<WorkspaceState>;
    };
    if (Array.isArray(parsed.credentials)) {
      for (const cred of parsed.credentials) {
        if (cred && typeof cred.username === 'string' && cred.salt && cred.hash) {
          credentialStore.set(cred.username.toLowerCase(), cred);
        }
      }
    }
    if (parsed.workspaceState && typeof parsed.workspaceState === 'object') {
      const ws = parsed.workspaceState;
      if (Array.isArray(ws.lookups)) workspaceState.lookups = ws.lookups;
      if (Array.isArray(ws.employees)) workspaceState.employees = ws.employees;
      if (Array.isArray(ws.contracts)) workspaceState.contracts = ws.contracts;
      if (Array.isArray(ws.projects)) workspaceState.projects = ws.projects;
      if (Array.isArray(ws.activities)) workspaceState.activities = ws.activities;
      if (Array.isArray(ws.invoices)) workspaceState.invoices = ws.invoices;
      if (Array.isArray(ws.invoicePayments)) workspaceState.invoicePayments = ws.invoicePayments;
      if (Array.isArray(ws.importBatches)) workspaceState.importBatches = ws.importBatches;
      if (Array.isArray(ws.dailyReports)) workspaceState.dailyReports = ws.dailyReports;
      if (Array.isArray(ws.documents)) workspaceState.documents = ws.documents;
      if (Array.isArray(ws.meetings)) workspaceState.meetings = ws.meetings;
      if (Array.isArray(ws.events)) workspaceState.events = ws.events;
      if (Array.isArray(ws.notifications)) workspaceState.notifications = ws.notifications;
      if (ws.systemSettings && typeof ws.systemSettings === 'object') {
        workspaceState.systemSettings = ws.systemSettings;
      }
      if (ws.dashboardWidgetsByUid && typeof ws.dashboardWidgetsByUid === 'object') {
        workspaceState.dashboardWidgetsByUid = ws.dashboardWidgetsByUid;
      }
    }
  } catch (err) {
    console.error('Failed to load persisted state:', err);
  }
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function persistStateNow(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    const tmpFile = `${STORE_FILE}.${process.pid}.tmp`;
    const payload = JSON.stringify({
      version: 1,
      savedAt: new Date().toISOString(),
      credentials: Array.from(credentialStore.values()),
      workspaceState,
    });
    fs.writeFileSync(tmpFile, payload, { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.error('Failed to persist state to disk:', err);
  }
}

function schedulePersistState(): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistStateNow();
  }, 250);
}

loadPersistedState();

function sanitizePermissions(raw: unknown, role: UserRole): PermissionKey[] {
  if (!Array.isArray(raw)) return [...ROLE_DEFAULT_PERMISSIONS[role]];
  const allowed = new Set<string>(ALL_PERMISSIONS);
  const filtered = raw.filter((p): p is PermissionKey => typeof p === 'string' && allowed.has(p));
  return filtered.length > 0 ? filtered : [...ROLE_DEFAULT_PERMISSIONS[role]];
}

function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function signLocalToken(payload: { uid: string; username: string; exp: number }): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(encoded).digest('base64url');
  return `jrq.${encoded}.${sig}`;
}

function verifyLocalToken(token: string): { uid: string; username: string } | null {
  if (!token.startsWith('jrq.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(encoded).digest('base64url');
  if (!timingSafeCompareStrings(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
      uid?: string;
      username?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.username || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return { uid: parsed.uid, username: parsed.username };
  } catch {
    return null;
  }
}

// Google Firebase ID token X.509 public key cache
let cachedGoogleCerts: Record<string, string> = {};
let certsFetchedAt = 0;

async function getGoogleCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (Object.keys(cachedGoogleCerts).length > 0 && now - certsFetchedAt < 30 * 60 * 1000) {
    return cachedGoogleCerts;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) throw new Error('Unable to fetch Firebase public keys');
  cachedGoogleCerts = (await res.json()) as Record<string, string>;
  certsFetchedAt = now;
  return cachedGoogleCerts;
}

async function verifyFirebaseIdToken(
  token: string
): Promise<{ uid: string; email: string; name: string } | null> {
  if (!FIREBASE_PROJECT_ID) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) return null;
    if (payload.email_verified !== true) return null;

    const certs = await getGoogleCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const valid = verifier.verify(cert, Buffer.from(parts[2], 'base64url'));
    if (!valid) return null;

    return {
      uid: payload.sub,
      email: (payload.email || '').toLowerCase(),
      name: payload.name || payload.email || 'کاربر سازمانی',
    };
  } catch {
    return null;
  }
}

function buildLocalProfile(cred: StoredCredential): UserProfile {
  const uid = `local_${cred.username}`;
  return {
    uid,
    email: `${cred.username}@jaraqeh.local`,
    username: cred.username,
    displayName: cred.fullName,
    role: cred.role,
    delegationRank: cred.delegationRank,
    permissions: cred.permissions,
    employeeId: cred.employeeId,
    internalUnitId: cred.internalUnitId,
    orgId: ORG_ID,
    isActive: cred.isActive,
    telegramChatId: '',
    dashboardWidgets: workspaceState.dashboardWidgetsByUid[uid] || DEFAULT_DASHBOARD_WIDGETS,
    createdAt: cred.updatedAt,
    updatedAt: cred.updatedAt,
    authMode: 'local',
  };
}

function buildEnvAdminCredential(): StoredCredential {
  const emp = workspaceState.employees.find((e) => e.role === 'admin') || workspaceState.employees[0];
  return {
    username: 'admin',
    salt: '',
    hash: '',
    employeeId: emp?.id || 'emp_1',
    fullName: emp?.fullName || 'مدیر سیستم',
    role: 'admin',
    internalUnitId: emp?.internalUnitId || 'unit_2',
    delegationRank: 1,
    permissions: [...ALL_PERMISSIONS],
    isActive: true,
    updatedAt: new Date().toISOString(),
    orgId: ORG_ID,
  };
}

async function resolveAuthSession(req: Request): Promise<VerifiedSession | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  // 1. Check local HMAC Bearer token
  const localVerified = verifyLocalToken(token);
  if (localVerified) {
    const uname = localVerified.username.toLowerCase();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (uname === 'admin' && envPasscode.length > 0 && !credentialStore.has('admin')) {
      const adm = buildEnvAdminCredential();
      return {
        uid: localVerified.uid,
        email: 'admin@jaraqeh.local',
        username: 'admin',
        displayName: adm.fullName,
        role: 'admin',
        delegationRank: 1,
        permissions: [...ALL_PERMISSIONS],
        employeeId: adm.employeeId,
        internalUnitId: adm.internalUnitId,
        authMode: 'local',
      };
    }

    const cred = credentialStore.get(uname);
    if (!cred || !cred.isActive) return null;
    // Reflect latest employee role/permissions if updated
    const linkedEmp = workspaceState.employees.find(
      (e) => e.id === cred.employeeId || e.username.toLowerCase() === uname
    );
    const role = linkedEmp?.role || cred.role;
    const permissions =
      role === 'admin'
        ? [...ALL_PERMISSIONS]
        : sanitizePermissions(linkedEmp?.permissions || cred.permissions, role);
    const delegationRank = linkedEmp?.delegationRank ?? cred.delegationRank ?? ROLE_DELEGATION_RANK[role];

    return {
      uid: localVerified.uid,
      email: `${cred.username}@jaraqeh.local`,
      username: cred.username,
      displayName: linkedEmp?.fullName || cred.fullName,
      role,
      delegationRank,
      permissions,
      employeeId: linkedEmp?.id || cred.employeeId,
      internalUnitId: linkedEmp?.internalUnitId || cred.internalUnitId,
      authMode: 'local',
    };
  }

  // 2. Check Firebase ID token
  const fbVerified = await verifyFirebaseIdToken(token);
  if (fbVerified) {
    const isBootstrap = fbVerified.email === BOOTSTRAP_ADMIN_EMAIL;
    const linkedEmp = workspaceState.employees.find((e) => e.linkedUid === fbVerified.uid);
    const role: UserRole = isBootstrap ? 'admin' : linkedEmp?.role || 'employee';
    const permissions =
      role === 'admin'
        ? [...ALL_PERMISSIONS]
        : sanitizePermissions(linkedEmp?.permissions, role);
    return {
      uid: fbVerified.uid,
      email: fbVerified.email,
      username: linkedEmp?.username || fbVerified.email.split('@')[0] || 'user',
      displayName: linkedEmp?.fullName || fbVerified.name,
      role,
      delegationRank: linkedEmp?.delegationRank ?? ROLE_DELEGATION_RANK[role],
      permissions,
      employeeId: linkedEmp?.id || (isBootstrap ? 'emp_1' : ''),
      internalUnitId: linkedEmp?.internalUnitId || 'unit_1',
      authMode: 'google',
    };
  }

  return null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  void resolveAuthSession(req).then((session) => {
    if (!session) {
      res.status(401).json({ ok: false, error: 'نشست کاربری معتبر نیست. لطفاً مجدداً وارد شوید.' });
      return;
    }
    req.authSession = session;
    next();
  });
}

function hasPerm(session: VerifiedSession, perm: PermissionKey): boolean {
  return session.role === 'admin' || session.permissions.includes(perm);
}

function filterStateForSession(session: VerifiedSession): Omit<WorkspaceState, 'dashboardWidgetsByUid'> {
  const isAdmin = session.role === 'admin';
  const isUnitMgr = session.role === 'unit_manager';

  const canFinance = hasPerm(session, 'view_finance');
  const canTasks = hasPerm(session, 'view_tasks');
  const canDaily = hasPerm(session, 'view_daily_reports');
  const canDocs = hasPerm(session, 'view_documents');
  const canMeetings = hasPerm(session, 'view_meetings');
  const canEvents = hasPerm(session, 'view_events');
  const canProjects = hasPerm(session, 'view_projects') || canTasks || canFinance;

  const activities = !canTasks
    ? []
    : isAdmin
      ? workspaceState.activities
      : isUnitMgr
        ? workspaceState.activities.filter(
            (a) =>
              a.internalUnitId === session.internalUnitId ||
              a.employeeId === session.employeeId ||
              a.delegatorEmployeeId === session.employeeId ||
              a.createdByUid === session.uid
          )
        : workspaceState.activities.filter(
            (a) =>
              a.employeeId === session.employeeId ||
              a.delegatorEmployeeId === session.employeeId ||
              a.createdByUid === session.uid ||
              a.delegationHistory.some((h) => h.toEmployeeId === session.employeeId || h.fromEmployeeId === session.employeeId)
          );

  const dailyReports = !canDaily
    ? []
    : isAdmin
      ? workspaceState.dailyReports
      : isUnitMgr
        ? workspaceState.dailyReports.filter(
            (r) => r.internalUnitId === session.internalUnitId || r.employeeId === session.employeeId
          )
        : workspaceState.dailyReports.filter(
            (r) => r.employeeId === session.employeeId || r.authorUid === session.uid
          );

  const notifications = isAdmin
    ? workspaceState.notifications
    : workspaceState.notifications.filter((n) => n.recipientUid === session.uid);

  return {
    lookups: workspaceState.lookups,
    employees: workspaceState.employees,
    contracts: canProjects ? workspaceState.contracts : [],
    projects: canProjects ? workspaceState.projects : [],
    activities,
    invoices: canFinance ? workspaceState.invoices : [],
    invoicePayments: canFinance ? workspaceState.invoicePayments : [],
    importBatches: isAdmin || isUnitMgr ? workspaceState.importBatches : [],
    dailyReports,
    documents: canDocs ? workspaceState.documents : [],
    meetings: canMeetings ? workspaceState.meetings : [],
    events: canEvents ? workspaceState.events : [],
    notifications,
    systemSettings: isAdmin
      ? workspaceState.systemSettings
      : {
          ...workspaceState.systemSettings,
          telegramChatId: '',
          lastTestResult: '',
        },
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Auto-persist local server state after successful auth/workspace mutations
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isMutatingRoute =
      (req.method === 'POST' || req.method === 'DELETE') &&
      (req.path === '/api/auth/claim-admin' ||
        req.path.startsWith('/api/auth/accounts') ||
        req.path === '/api/auth/sync-credentials' ||
        req.path === '/api/workspace/sync' ||
        req.path === '/api/workspace/mutate');
    if (isMutatingRoute) {
      res.on('finish', () => {
        if (res.statusCode < 400) {
          schedulePersistState();
        }
      });
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      appName: 'سامانه مدیریت جرقه',
      uptimeSeconds: Math.floor(process.uptime()),
      telegramEnvConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    });
  });

  // Public auth status (only reveals whether first-run admin claim is available)
  app.get('/api/auth/status', (_req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const adminConfigured = envPasscode.length > 0 || credentialStore.has('admin');
    res.json({
      ok: true,
      adminConfigured,
      envPasscodeActive: envPasscode.length > 0,
      accountCount: credentialStore.size + (envPasscode.length > 0 && !credentialStore.has('admin') ? 1 : 0),
    });
  });

  // First-run one-time admin password claim (only works if ADMIN_PASSCODE env is unset and admin not yet claimed)
  app.post('/api/auth/claim-admin', (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0 || credentialStore.has('admin')) {
      res.status(409).json({
        ok: false,
        error: 'حساب مدیر سیستم قبلاً راه‌اندازی شده است. لطفاً با نام کاربری و رمز عبور وارد شوید.',
      });
      return;
    }
    const body = req.body as { password?: unknown; displayName?: unknown };
    const password = typeof body.password === 'string' ? body.password : '';
    const displayName =
      typeof body.displayName === 'string' && body.displayName.trim().length > 0
        ? body.displayName.trim().slice(0, 100)
        : 'مدیر سیستم';

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ ok: false, error: 'رمز عبور مدیر باید حداقل ۶ کاراکتر باشد.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const adminEmp = workspaceState.employees.find((e) => e.role === 'admin') || workspaceState.employees[0];
    const cred: StoredCredential = {
      username: 'admin',
      salt,
      hash,
      employeeId: adminEmp?.id || 'emp_1',
      fullName: adminEmp?.fullName || displayName,
      role: 'admin',
      internalUnitId: adminEmp?.internalUnitId || 'unit_2',
      delegationRank: 1,
      permissions: [...ALL_PERMISSIONS],
      isActive: true,
      updatedAt: new Date().toISOString(),
      orgId: ORG_ID,
    };
    credentialStore.set('admin', cred);

    const profile = buildLocalProfile(cred);
    const token = signLocalToken({
      uid: profile.uid,
      username: 'admin',
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });

    res.json({ ok: true, token, profile });
  });

  // Local username & password login
  app.post('/api/auth/login', (req, res) => {
    const body = req.body as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!USERNAME_RE.test(username) || password.length < 4 || password.length > 128) {
      res.status(400).json({ ok: false, error: 'نام کاربری یا رمز عبور نامعتبر است.' });
      return;
    }

    // Environment ADMIN_PASSCODE always takes precedence for 'admin'
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (username === 'admin' && envPasscode.length > 0) {
      if (!timingSafeCompareStrings(password, envPasscode)) {
        res.status(401).json({ ok: false, error: 'نام کاربری یا رمز عبور اشتباه است.' });
        return;
      }
      const cred = credentialStore.get('admin') || buildEnvAdminCredential();
      const profile = buildLocalProfile(cred);
      const token = signLocalToken({
        uid: profile.uid,
        username: 'admin',
        exp: Date.now() + 12 * 60 * 60 * 1000,
      });
      res.json({ ok: true, token, profile });
      return;
    }

    const cred = credentialStore.get(username);
    if (!cred || !verifyPassword(password, cred.salt, cred.hash)) {
      res.status(401).json({ ok: false, error: 'نام کاربری یا رمز عبور اشتباه است.' });
      return;
    }

    if (!cred.isActive) {
      res.status(403).json({ ok: false, error: 'حساب کاربری شما غیرفعال شده است. با مدیر سیستم تماس بگیرید.' });
      return;
    }

    // Refresh latest employee role/permissions
    const linkedEmp = workspaceState.employees.find(
      (e) => e.id === cred.employeeId || e.username.toLowerCase() === username
    );
    const effectiveCred: StoredCredential = linkedEmp
      ? {
          ...cred,
          fullName: linkedEmp.fullName,
          role: linkedEmp.role,
          internalUnitId: linkedEmp.internalUnitId,
          delegationRank: linkedEmp.delegationRank ?? ROLE_DELEGATION_RANK[linkedEmp.role],
          permissions:
            linkedEmp.role === 'admin'
              ? [...ALL_PERMISSIONS]
              : sanitizePermissions(linkedEmp.permissions, linkedEmp.role),
          isActive: linkedEmp.isActive,
        }
      : cred;

    if (!effectiveCred.isActive) {
      res.status(403).json({ ok: false, error: 'حساب کاربری شما غیرفعال شده است.' });
      return;
    }

    const profile = buildLocalProfile(effectiveCred);
    const token = signLocalToken({
      uid: profile.uid,
      username: effectiveCred.username,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });
    res.json({ ok: true, token, profile });
  });

  // Verify current Bearer session
  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const s = req.authSession!;
    res.json({
      ok: true,
      profile: {
        uid: s.uid,
        email: s.email,
        username: s.username,
        displayName: s.displayName,
        role: s.role,
        delegationRank: s.delegationRank,
        permissions: s.permissions,
        employeeId: s.employeeId,
        internalUnitId: s.internalUnitId,
        orgId: ORG_ID,
        isActive: true,
        telegramChatId: '',
        dashboardWidgets: workspaceState.dashboardWidgetsByUid[s.uid] || DEFAULT_DASHBOARD_WIDGETS,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        authMode: s.authMode,
      } satisfies UserProfile,
    });
  });

  // Admin: Create or update employee local login account (hashes password via scrypt)
  app.post('/api/auth/accounts', requireAuth, (req: AuthedRequest, res) => {
    const s = req.authSession!;
    if (!hasPerm(s, 'manage_employees')) {
      res.status(403).json({ ok: false, error: 'شما مجوز ایجاد یا ویرایش حساب کاربری کارکنان را ندارید.' });
      return;
    }

    const body = req.body as {
      username?: unknown;
      password?: unknown;
      employeeId?: unknown;
      fullName?: unknown;
      role?: unknown;
      internalUnitId?: unknown;
      delegationRank?: unknown;
      permissions?: unknown;
      isActive?: unknown;
    };

    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const employeeId = typeof body.employeeId === 'string' ? body.employeeId.trim() : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 120) : '';
    const role: UserRole =
      body.role === 'admin' || body.role === 'unit_manager' || body.role === 'finance' || body.role === 'employee'
        ? body.role
        : 'employee';
    const internalUnitId = typeof body.internalUnitId === 'string' ? body.internalUnitId.trim() : 'unit_1';
    const delegationRank =
      typeof body.delegationRank === 'number' && body.delegationRank >= 1 && body.delegationRank <= 10
        ? body.delegationRank
        : ROLE_DELEGATION_RANK[role];
    const isActive = typeof body.isActive === 'boolean' ? body.isActive : true;
    const permissions = role === 'admin' ? [...ALL_PERMISSIONS] : sanitizePermissions(body.permissions, role);

    if (!USERNAME_RE.test(username)) {
      res.status(400).json({
        ok: false,
        error: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر و شامل حروف انگلیسی، عدد، نقطه، خط تیره یا زیرخط باشد.',
      });
      return;
    }

    const existing = credentialStore.get(username);
    if (!existing && password.length < 6) {
      res.status(400).json({ ok: false, error: 'برای ایجاد حساب کاربری جدید، رمز عبور حداقل ۶ کاراکتر الزامی است.' });
      return;
    }
    if (password.length > 0 && (password.length < 6 || password.length > 128)) {
      res.status(400).json({ ok: false, error: 'رمز عبور جدید باید بین ۶ تا ۱۲۸ کاراکتر باشد.' });
      return;
    }

    const hashed = password.length >= 6 ? hashPassword(password) : { salt: existing!.salt, hash: existing!.hash };
    const record: StoredCredential = {
      username,
      salt: hashed.salt,
      hash: hashed.hash,
      employeeId,
      fullName: fullName || existing?.fullName || username,
      role,
      internalUnitId,
      delegationRank,
      permissions,
      isActive,
      updatedAt: new Date().toISOString(),
      orgId: ORG_ID,
    };
    credentialStore.set(username, record);

    res.json({
      ok: true,
      credentialRecord: record,
    });
  });

  // Admin: Hydrate server credential store from admin-only Firestore tbl_UserCredentials
  app.post('/api/auth/sync-credentials', requireAuth, (req: AuthedRequest, res) => {
    const s = req.authSession!;
    if (s.role !== 'admin') {
      res.status(403).json({ ok: false, error: 'فقط مدیر سیستم مجاز به همگام‌سازی حساب‌ها است.' });
      return;
    }
    const body = req.body as { credentials?: unknown };
    if (Array.isArray(body.credentials)) {
      for (const item of body.credentials.slice(0, 200)) {
        const c = item as Partial<StoredCredential>;
        if (
          typeof c.username === 'string' &&
          USERNAME_RE.test(c.username.toLowerCase()) &&
          typeof c.salt === 'string' &&
          typeof c.hash === 'string' &&
          c.hash.length > 0
        ) {
          const uname = c.username.toLowerCase();
          const role: UserRole =
            c.role === 'admin' || c.role === 'unit_manager' || c.role === 'finance' || c.role === 'employee'
              ? c.role
              : 'employee';
          credentialStore.set(uname, {
            username: uname,
            salt: c.salt,
            hash: c.hash,
            employeeId: typeof c.employeeId === 'string' ? c.employeeId : '',
            fullName: typeof c.fullName === 'string' ? c.fullName : uname,
            role,
            internalUnitId: typeof c.internalUnitId === 'string' ? c.internalUnitId : 'unit_1',
            delegationRank: typeof c.delegationRank === 'number' ? c.delegationRank : ROLE_DELEGATION_RANK[role],
            permissions: sanitizePermissions(c.permissions, role),
            isActive: c.isActive !== false,
            updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : new Date().toISOString(),
            orgId: ORG_ID,
          });
        }
      }
    }
    res.json({ ok: true, count: credentialStore.size });
  });

  // Admin: Delete a local account
  app.delete('/api/auth/accounts/:username', requireAuth, (req: AuthedRequest, res) => {
    const s = req.authSession!;
    if (!hasPerm(s, 'manage_employees')) {
      res.status(403).json({ ok: false, error: 'عدم دسترسی برای حذف حساب کاربری.' });
      return;
    }
    const uname = String(req.params.username || '').trim().toLowerCase();
    if (uname && uname !== 'admin') {
      credentialStore.delete(uname);
    }
    res.json({ ok: true });
  });

  // Authenticated workspace state fetch (RBAC filtered on the server)
  app.get('/api/workspace/state', requireAuth, (req: AuthedRequest, res) => {
    const s = req.authSession!;
    res.json({
      ok: true,
      data: filterStateForSession(s),
    });
  });

  // Authenticated Google Admin syncs latest Firestore snapshot to server mirror
  app.post('/api/workspace/sync', requireAuth, (req: AuthedRequest, res) => {
    const s = req.authSession!;
    if (s.role !== 'admin') {
      res.status(403).json({ ok: false, error: 'دسترسی غیرمجاز.' });
      return;
    }
    const body = req.body as Partial<WorkspaceState>;
    if (Array.isArray(body.lookups)) workspaceState.lookups = body.lookups;
    if (Array.isArray(body.employees)) workspaceState.employees = body.employees;
    if (Array.isArray(body.contracts)) workspaceState.contracts = body.contracts;
    if (Array.isArray(body.projects)) workspaceState.projects = body.projects;
    if (Array.isArray(body.activities)) workspaceState.activities = body.activities;
    if (Array.isArray(body.invoices)) workspaceState.invoices = body.invoices;
    if (Array.isArray(body.invoicePayments)) workspaceState.invoicePayments = body.invoicePayments;
    if (Array.isArray(body.importBatches)) workspaceState.importBatches = body.importBatches;
    if (Array.isArray(body.dailyReports)) workspaceState.dailyReports = body.dailyReports;
    if (Array.isArray(body.documents)) workspaceState.documents = body.documents;
    if (Array.isArray(body.meetings)) workspaceState.meetings = body.meetings;
    if (Array.isArray(body.events)) workspaceState.events = body.events;
    if (Array.isArray(body.notifications)) workspaceState.notifications = body.notifications;
    if (body.systemSettings && typeof body.systemSettings === 'object') {
      workspaceState.systemSettings = body.systemSettings;
    }
    res.json({ ok: true });
  });

  // Authenticated RBAC-enforced mutation route for local-session users
  app.post('/api/workspace/mutate', requireAuth, (req: AuthedRequest, res) => {
    const s = req.authSession!;
    const body = req.body as {
      action?: string;
      payload?: Record<string, unknown>;
    };

    const action = body.action || '';
    const p = body.payload || {};

    const upsertById = <T extends { id: string }>(arr: T[], item: T): T[] => {
      const idx = arr.findIndex((x) => x.id === item.id);
      if (idx >= 0) {
        const copy = [...arr];
        copy[idx] = item;
        return copy;
      }
      return [item, ...arr];
    };

    switch (action) {
      case 'updateDashboardWidgets': {
        const widgets = Array.isArray(p.widgets)
          ? p.widgets.filter((w): w is string => typeof w === 'string').slice(0, 20)
          : DEFAULT_DASHBOARD_WIDGETS;
        workspaceState.dashboardWidgetsByUid[s.uid] = widgets;
        res.json({ ok: true });
        return;
      }

      case 'saveActivity': {
        const item = p.item as Activity | undefined;
        if (!item?.id) {
          res.status(400).json({ ok: false, error: 'داده وظیفه معتبر نیست.' });
          return;
        }
        const existing = workspaceState.activities.find((a) => a.id === item.id);
        const isDelegating = existing && existing.employeeId !== item.employeeId;

        if (!existing && !hasPerm(s, 'manage_tasks') && !hasPerm(s, 'view_tasks')) {
          res.status(403).json({ ok: false, error: 'شما مجوز ثبت وظیفه ندارید.' });
          return;
        }
        if (isDelegating) {
          if (!hasPerm(s, 'delegate_tasks')) {
            res.status(403).json({ ok: false, error: 'نقش شما مجوز ارجاع وظیفه به دیگران را ندارد.' });
            return;
          }
          const targetEmp = workspaceState.employees.find((e) => e.id === item.employeeId);
          const targetRank = targetEmp?.delegationRank ?? ROLE_DELEGATION_RANK[targetEmp?.role || 'employee'];
          if (s.role !== 'admin' && targetRank < s.delegationRank) {
            res.status(403).json({
              ok: false,
              error: 'ارجاع به سطح سازمانی بالاتر از نقش شما مجاز نیست.',
            });
            return;
          }
          if (s.role === 'unit_manager' && targetEmp && targetEmp.internalUnitId !== s.internalUnitId && targetRank <= s.delegationRank) {
            res.status(403).json({
              ok: false,
              error: 'مدیر واحد صرفاً به کارکنان واحد خود یا سطوح اجرایی پایین‌تر مجاز به ارجاع است.',
            });
            return;
          }
        }
        workspaceState.activities = upsertById(workspaceState.activities, item);
        res.json({ ok: true });
        return;
      }

      case 'deleteActivity': {
        const id = String(p.id || '');
        const existing = workspaceState.activities.find((a) => a.id === id);
        if (!existing) {
          res.json({ ok: true });
          return;
        }
        if (s.role !== 'admin' && !hasPerm(s, 'manage_tasks') && existing.createdByUid !== s.uid) {
          res.status(403).json({ ok: false, error: 'شما مجوز حذف این وظیفه را ندارید.' });
          return;
        }
        workspaceState.activities = workspaceState.activities.filter((a) => a.id !== id);
        res.json({ ok: true });
        return;
      }

      case 'importActivities': {
        if (!hasPerm(s, 'manage_tasks')) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به ایمپورت گروهی.' });
          return;
        }
        const inserted = (p.inserted as Activity[]) || [];
        const batchLog = p.batchLog as ImportBatch | undefined;
        workspaceState.activities = [...inserted, ...workspaceState.activities];
        if (batchLog) workspaceState.importBatches = [batchLog, ...workspaceState.importBatches];
        res.json({ ok: true });
        return;
      }

      case 'saveProject': {
        if (!hasPerm(s, 'manage_projects')) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به ثبت یا ویرایش پروژه.' });
          return;
        }
        workspaceState.projects = upsertById(workspaceState.projects, p.item as Project);
        res.json({ ok: true });
        return;
      }

      case 'deleteProject': {
        if (s.role !== 'admin') {
          res.status(403).json({ ok: false, error: 'حذف پروژه فقط برای مدیر سیستم مجاز است.' });
          return;
        }
        workspaceState.projects = workspaceState.projects.filter((x) => x.id !== String(p.id || ''));
        res.json({ ok: true });
        return;
      }

      case 'saveContract': {
        if (!hasPerm(s, 'manage_projects') && !hasPerm(s, 'manage_finance')) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به مدیریت قراردادها.' });
          return;
        }
        workspaceState.contracts = upsertById(workspaceState.contracts, p.item as Contract);
        res.json({ ok: true });
        return;
      }

      case 'deleteContract': {
        if (s.role !== 'admin') {
          res.status(403).json({ ok: false, error: 'حذف قرارداد فقط برای مدیر سیستم مجاز است.' });
          return;
        }
        workspaceState.contracts = workspaceState.contracts.filter((x) => x.id !== String(p.id || ''));
        res.json({ ok: true });
        return;
      }

      case 'saveEmployee': {
        if (!hasPerm(s, 'manage_employees')) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به تعریف کارکنان و دسترسی‌ها.' });
          return;
        }
        workspaceState.employees = upsertById(workspaceState.employees, p.item as Employee);
        res.json({ ok: true });
        return;
      }

      case 'deleteEmployee': {
        if (!hasPerm(s, 'manage_employees')) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به حذف کارمند.' });
          return;
        }
        workspaceState.employees = workspaceState.employees.filter((x) => x.id !== String(p.id || ''));
        res.json({ ok: true });
        return;
      }

      case 'saveInvoice': {
        if (!hasPerm(s, 'manage_finance')) {
          res.status(403).json({ ok: false, error: 'شما مجوز ثبت یا ویرایش فاکتور و پیگیری مالی را ندارید.' });
          return;
        }
        workspaceState.invoices = upsertById(workspaceState.invoices, p.item as Invoice);
        res.json({ ok: true });
        return;
      }

      case 'deleteInvoice': {
        if (s.role !== 'admin') {
          res.status(403).json({ ok: false, error: 'حذف فاکتور فقط برای مدیر سیستم مجاز است.' });
          return;
        }
        workspaceState.invoices = workspaceState.invoices.filter((x) => x.id !== String(p.id || ''));
        res.json({ ok: true });
        return;
      }

      case 'addInvoicePayment': {
        if (!hasPerm(s, 'manage_finance')) {
          res.status(403).json({ ok: false, error: 'شما مجوز ثبت پرداخت مالی را ندارید.' });
          return;
        }
        workspaceState.invoicePayments = upsertById(workspaceState.invoicePayments, p.payment as InvoicePayment);
        if (p.invoice) workspaceState.invoices = upsertById(workspaceState.invoices, p.invoice as Invoice);
        res.json({ ok: true });
        return;
      }

      case 'deleteInvoicePayment': {
        if (!hasPerm(s, 'manage_finance')) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به حذف پرداخت.' });
          return;
        }
        workspaceState.invoicePayments = workspaceState.invoicePayments.filter((x) => x.id !== String(p.paymentId || ''));
        if (p.invoice) workspaceState.invoices = upsertById(workspaceState.invoices, p.invoice as Invoice);
        res.json({ ok: true });
        return;
      }

      case 'saveLookupItem': {
        if (!hasPerm(s, 'manage_lookups')) {
          res.status(403).json({ ok: false, error: 'ویرایش اطلاعات پایه صرفاً برای مدیر مجاز است.' });
          return;
        }
        workspaceState.lookups = upsertById(workspaceState.lookups, p.item as LookupItem);
        res.json({ ok: true });
        return;
      }

      case 'deleteLookupItem': {
        if (!hasPerm(s, 'manage_lookups')) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به حذف اطلاعات پایه.' });
          return;
        }
        workspaceState.lookups = workspaceState.lookups.filter((x) => x.id !== String(p.id || ''));
        res.json({ ok: true });
        return;
      }

      case 'saveDailyReport': {
        if (!hasPerm(s, 'view_daily_reports')) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به گزارش روزانه.' });
          return;
        }
        const rep = p.item as DailyReport;
        const existing = workspaceState.dailyReports.find((r) => r.id === rep.id);
        if (existing && existing.status !== rep.status && !hasPerm(s, 'approve_daily_reports')) {
          res.status(403).json({ ok: false, error: 'تایید گزارش روزانه فقط برای مدیر واحد یا مدیر سیستم مجاز است.' });
          return;
        }
        workspaceState.dailyReports = upsertById(workspaceState.dailyReports, rep);
        res.json({ ok: true });
        return;
      }

      case 'deleteDailyReport': {
        const id = String(p.id || '');
        const existing = workspaceState.dailyReports.find((r) => r.id === id);
        if (existing && s.role !== 'admin' && existing.authorUid !== s.uid && existing.employeeId !== s.employeeId) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به حذف این گزارش.' });
          return;
        }
        workspaceState.dailyReports = workspaceState.dailyReports.filter((x) => x.id !== id);
        res.json({ ok: true });
        return;
      }

      case 'saveDocument': {
        if (!hasPerm(s, 'view_documents')) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به بخش مستندات.' });
          return;
        }
        workspaceState.documents = upsertById(workspaceState.documents, p.item as DocumentRecord);
        res.json({ ok: true });
        return;
      }

      case 'saveMeeting': {
        if (!hasPerm(s, 'manage_meetings') && !hasPerm(s, 'view_meetings')) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به جلسات.' });
          return;
        }
        workspaceState.meetings = upsertById(workspaceState.meetings, p.item as MeetingRecord);
        res.json({ ok: true });
        return;
      }

      case 'saveEvent': {
        if (!hasPerm(s, 'manage_events') && !hasPerm(s, 'view_events')) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به همایش‌ها.' });
          return;
        }
        workspaceState.events = upsertById(workspaceState.events, p.item as EventRecord);
        res.json({ ok: true });
        return;
      }

      case 'pushNotification': {
        workspaceState.notifications = upsertById(workspaceState.notifications, p.item as NotificationItem);
        res.json({ ok: true });
        return;
      }

      case 'markNotificationRead': {
        const id = String(p.id || '');
        workspaceState.notifications = workspaceState.notifications.map((n) =>
          n.id === id ? { ...n, isRead: true } : n
        );
        res.json({ ok: true });
        return;
      }

      case 'saveTelegramSettings': {
        if (!hasPerm(s, 'manage_settings')) {
          res.status(403).json({ ok: false, error: 'عدم دسترسی به تنظیمات سامانه.' });
          return;
        }
        workspaceState.systemSettings = p.item as SystemSetting;
        res.json({ ok: true });
        return;
      }

      default:
        res.status(400).json({ ok: false, error: 'عملیات نامعتبر است.' });
    }
  });

  // Protected Telegram test route (requires authenticated admin/settings user)
  app.post('/api/telegram/test', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const s = req.authSession!;
      if (!hasPerm(s, 'manage_settings') && !hasPerm(s, 'view_settings')) {
        res.status(403).json({ ok: false, error: 'شما مجوز تست اتصال تلگرام را ندارید.' });
        return;
      }

      const body = req.body as {
        botToken?: unknown;
        chatId?: unknown;
        message?: unknown;
      };

      const rawToken =
        typeof body.botToken === 'string' && body.botToken.trim().length > 0
          ? body.botToken.trim()
          : (process.env.TELEGRAM_BOT_TOKEN || '').trim();
      const chatId = typeof body.chatId === 'string' ? body.chatId.trim() : '';
      const message =
        typeof body.message === 'string' && body.message.trim().length > 0
          ? body.message.trim().slice(0, 800)
          : 'پیام آزمایشی از سامانه مدیریت جرقه: اتصال ربات تلگرام با موفقیت برقرار شد.';

      if (!rawToken) {
        res.status(400).json({
          ok: false,
          error: 'توکن ربات تلگرام تنظیم نشده است. توکن را در فیلد تست وارد کنید یا در متغیر محیطی TELEGRAM_BOT_TOKEN سرور قرار دهید.',
        });
        return;
      }

      if (!TELEGRAM_TOKEN_RE.test(rawToken)) {
        res.status(400).json({
          ok: false,
          error: 'فرمت توکن ربات تلگرام معتبر نیست (مثال: 123456789:ABCdef...).',
        });
        return;
      }

      if (!TELEGRAM_CHAT_ID_RE.test(chatId)) {
        res.status(400).json({
          ok: false,
          error: 'شناسه چت (Chat ID) باید عددی معتبر باشد.',
        });
        return;
      }

      // Outbound request strictly pinned to api.telegram.org
      const telegramEndpoint = new URL(`https://api.telegram.org/bot${rawToken}/sendMessage`);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);

      const tgRes = await fetch(telegramEndpoint.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      const tgData = (await tgRes.json().catch(() => ({}))) as {
        ok?: boolean;
        description?: string;
        result?: { message_id?: number };
      };

      if (!tgRes.ok || !tgData.ok) {
        res.status(502).json({
          ok: false,
          error: tgData.description || 'پاسخ ناموفق از سرور تلگرام دریافت شد.',
        });
        return;
      }

      res.json({
        ok: true,
        messageId: tgData.result?.message_id ?? null,
        detail: 'پیام با موفقیت به تلگرام ارسال شد.',
      });
    } catch (error) {
      console.error('Telegram API error:', error);
      res.status(500).json({
        ok: false,
        error: 'خطا در برقراری ارتباط با سرور تلگرام. دسترسی شبکه و صحت توکن را بررسی کنید.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jaraqeh Management Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
