import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, logOut, OperationType } from '../lib/firebase';
import { buildSeedDataset, ORG_ID } from '../data/seedData';
import {
  ALL_PERMISSIONS,
  DEFAULT_DASHBOARD_WIDGETS,
  INVOICE_STAGE_LABEL_MAP,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_DELEGATION_RANK,
  TAB_REQUIRED_PERMISSION,
  type Activity,
  type Contract,
  type DailyReport,
  type DocumentRecord,
  type Employee,
  type EventRecord,
  type ImportBatch,
  type Invoice,
  type InvoiceChangeLog,
  type InvoiceFollowUp,
  type InvoiceFollowUpStage,
  type InvoicePayment,
  type LookupItem,
  type LookupTableKey,
  type MeetingRecord,
  type NavTab,
  type NotificationItem,
  type PaymentStatus,
  type PermissionKey,
  type Project,
  type SystemSetting,
  type UserProfile,
  type UserRole,
} from '../types/models';
import {
  computeDuration,
  computePendingDays,
  formatRial,
  gregorianToShamsi,
  todayGregorian,
  todayShamsi,
} from '../utils/jalali';

const BOOTSTRAP_ADMIN_EMAIL = 'kheiri.saeed@gmail.com';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface WorkspaceContextValue {
  authReady: boolean;
  isAuthenticated: boolean;
  authMode: 'google' | 'local' | null;
  user: User | null;
  profile: UserProfile | null;
  allProfiles: UserProfile[];
  loadingData: boolean;
  dataError: string | null;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: 'success' | 'error' | 'info') => void;

  // Dual Auth Actions
  loginWithCredentials: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  claimInitialAdmin: (password: string, displayName?: string) => Promise<{ ok: boolean; error?: string }>;
  signOutSession: () => Promise<void>;
  getAuthHeader: () => Promise<Record<string, string>>;

  // Collections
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
  systemSettings: SystemSetting | null;

  // Helper getters & RBAC
  getLookupTitle: (id: string) => string;
  getLookupList: (tableKey: LookupTableKey) => LookupItem[];
  getEmployeeName: (id: string) => string;
  getProjectTitle: (id: string) => string;
  getContractTitle: (id: string) => string;
  isStatusClosed: (statusId: string) => boolean;
  effectiveRole: UserRole;
  effectiveDelegationRank: number;
  effectivePermissions: PermissionKey[];
  hasPermission: (perm: PermissionKey) => boolean;
  canAccessTab: (tab: NavTab) => boolean;
  canDelegateToEmployee: (emp: Employee) => boolean;
  getDelegatableEmployees: () => Employee[];
  canManageAll: boolean;
  canManageUnit: boolean;
  canManageFinance: boolean;

  // Actions
  refreshAll: () => Promise<void>;
  reseedWorkspace: () => Promise<void>;
  updateDashboardWidgets: (widgets: string[]) => Promise<void>;
  updateUserRole: (uid: string, role: UserRole, internalUnitId?: string) => Promise<void>;

  // Core CRUD
  saveActivity: (activity: Partial<Activity> & { id?: string }) => Promise<Activity>;
  deleteActivity: (id: string) => Promise<void>;
  importActivitiesFromExcel: (
    fileName: string,
    rows: Record<string, unknown>[]
  ) => Promise<{ newCount: number; duplicateCount: number }>;

  saveProject: (project: Partial<Project> & { id?: string }) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  saveContract: (contract: Partial<Contract> & { id?: string }) => Promise<void>;
  deleteContract: (id: string) => Promise<void>;
  saveEmployee: (
    employee: Partial<Employee> & { id?: string; password?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteEmployee: (id: string) => Promise<void>;

  saveInvoice: (invoice: Partial<Invoice> & { id?: string }) => Promise<void>;
  deleteInvoice: (id: string) => Promise<void>;
  addInvoicePayment: (payment: Omit<InvoicePayment, 'id' | 'orgId'>) => Promise<void>;
  deleteInvoicePayment: (paymentId: string, invoiceId: string) => Promise<void>;
  addInvoiceFollowUp: (
    invoiceId: string,
    input: {
      stage: InvoiceFollowUpStage;
      channel: string;
      contactPerson: string;
      summary: string;
      nextAction: string;
      nextFollowUpDate: string;
      dateGregorian?: string;
    }
  ) => Promise<void>;
  updateInvoiceFollowUpStage: (
    invoiceId: string,
    stage: InvoiceFollowUpStage,
    note?: string
  ) => Promise<void>;

  saveLookupItem: (item: Partial<LookupItem> & { id?: string; tableKey: LookupTableKey }) => Promise<void>;
  deleteLookupItem: (id: string) => Promise<void>;

  saveDailyReport: (report: Partial<DailyReport> & { id?: string }) => Promise<void>;
  deleteDailyReport: (id: string) => Promise<void>;

  saveDocument: (docItem: Partial<DocumentRecord> & { id?: string }) => Promise<void>;
  actOnDocumentApproval: (docId: string, decision: 'approved' | 'rejected', comment: string) => Promise<void>;

  saveMeeting: (meeting: Partial<MeetingRecord> & { id?: string }) => Promise<void>;
  convertMeetingItemToTask: (meetingId: string, itemId: string) => Promise<void>;

  saveEvent: (eventItem: Partial<EventRecord> & { id?: string }) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  pushNotification: (payload: Omit<NotificationItem, 'id' | 'orgId' | 'createdAtShamsi' | 'isRead'>) => Promise<void>;
  saveTelegramSettings: (patch: Partial<SystemSetting>) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function currentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function normalizeEmployee(e: Employee): Employee {
  const role: UserRole = e.role || 'employee';
  return {
    ...e,
    role,
    delegationRank: typeof e.delegationRank === 'number' ? e.delegationRank : ROLE_DELEGATION_RANK[role],
    username: e.username || '',
    hasAccount: Boolean(e.hasAccount),
    permissions:
      Array.isArray(e.permissions) && e.permissions.length > 0
        ? e.permissions
        : [...ROLE_DEFAULT_PERMISSIONS[role]],
  };
}

function normalizeInvoice(inv: Invoice): Invoice {
  const defaultStage: InvoiceFollowUpStage =
    inv.paymentStatus === 'paid'
      ? 'settled'
      : inv.paymentStatus === 'partial'
        ? 'partial_paid'
        : inv.paymentStatus === 'overdue'
          ? 'under_review'
          : 'issued';
  return {
    ...inv,
    followUpStage: inv.followUpStage || defaultStage,
    followUps: Array.isArray(inv.followUps) ? inv.followUps : [],
    changeLogs: Array.isArray(inv.changeLogs) ? inv.changeLogs : [],
  };
}

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [localToken, setLocalToken] = useState<string | null>(null);
  const localTokenRef = useRef<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [allProfiles, setAllProfiles] = useState<UserProfile[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [lookups, setLookups] = useState<LookupItem[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoicePayments, setInvoicePayments] = useState<InvoicePayment[]>([]);
  const [importBatches, setImportBatches] = useState<ImportBatch[]>([]);
  const [dailyReports, setDailyReports] = useState<DailyReport[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [systemSettings, setSystemSettings] = useState<SystemSetting | null>(null);

  const authMode: 'google' | 'local' | null = user ? 'google' : localToken && profile ? 'local' : null;
  const isAuthenticated = Boolean(authMode && profile);

  const showToast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = makeId('toast');
    setToast({ id, text, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  const getAuthHeader = useCallback(async (): Promise<Record<string, string>> => {
    if (localTokenRef.current) {
      return { Authorization: `Bearer ${localTokenRef.current}` };
    }
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      return { Authorization: `Bearer ${idToken}` };
    }
    return {};
  }, []);

  const callServerMutate = useCallback(
    async (action: string, payload: Record<string, unknown>): Promise<void> => {
      const headers = await getAuthHeader();
      const res = await fetch('/api/workspace/mutate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ action, payload }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        const msg = data.error || 'عملیات به دلیل محدودیت سطح دسترسی انجام نشد.';
        showToast(msg, 'error');
        throw new Error(msg);
      }
    },
    [getAuthHeader, showToast]
  );

  const writeSeedDataOnce = useCallback(async (adminUid: string, force = false) => {
    const sentinelRef = doc(db, 'tbl_SystemSettings', 'seed_v1');
    if (!force) {
      const existingSentinel = await getDoc(sentinelRef);
      if (existingSentinel.exists() && existingSentinel.data()?.seeded === true) {
        return false;
      }
    }

    const seed = buildSeedDataset(adminUid);
    const nowIso = new Date().toISOString();

    const commitChunk = async (
      ops: Array<{ col: string; id: string; data: Record<string, unknown> }>
    ) => {
      const batch = writeBatch(db);
      for (const op of ops) {
        batch.set(doc(db, op.col, op.id), op.data);
      }
      await batch.commit();
    };

    const allOps: Array<{ col: string; id: string; data: Record<string, unknown> }> = [];

    const pushCollection = <T extends { id: string }>(col: string, items: T[]) => {
      for (const item of items) {
        const { id, ...rest } = item;
        allOps.push({ col, id, data: rest as Record<string, unknown> });
      }
    };

    pushCollection('lkp_Items', seed.lookups);
    pushCollection('tbl_Employees', seed.employees);
    pushCollection('tbl_Contracts', seed.contracts);
    pushCollection('tbl_Projects', seed.projects);
    pushCollection('tbl_Activities', seed.activities);
    pushCollection('tbl_Invoices', seed.invoices);
    pushCollection('tbl_InvoicePayments', seed.invoicePayments);
    pushCollection('tbl_ImportBatches', seed.importBatches);
    pushCollection('tbl_DailyReports', seed.dailyReports);
    pushCollection('tbl_Documents', seed.documents);
    pushCollection('tbl_Meetings', seed.meetings);
    pushCollection('tbl_Events', seed.events);
    pushCollection('tbl_Notifications', seed.notifications);

    allOps.push({
      col: 'tbl_SystemSettings',
      id: 'seed_v1',
      data: {
        settingKey: 'seed_v1',
        seeded: true,
        telegramEnabled: false,
        telegramChatId: '',
        telegramNotifyTasks: true,
        telegramNotifyPayments: true,
        telegramNotifyChecklists: true,
        lastTestResult: '',
        updatedAt: nowIso,
        orgId: ORG_ID,
      },
    });

    for (let i = 0; i < allOps.length; i += 400) {
      await commitChunk(allOps.slice(i, i + 400));
    }
    return true;
  }, []);

  const loadLocalWorkspaceData = useCallback(async (token: string) => {
    setLoadingData(true);
    setDataError(null);
    try {
      const res = await fetch('/api/workspace/state', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        data?: {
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
        };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error || 'خطا در دریافت داده‌های سامانه.');
      }
      const d = json.data;
      const closedMap = new Set(
        d.lookups
          .filter((l) => l.tableKey === 'lkp_ExecutionStatuses' && l.isClosed)
          .map((l) => l.id)
      );
      setLookups([...d.lookups].sort((a, b) => a.sortOrder - b.sortOrder));
      setEmployees(d.employees.map(normalizeEmployee));
      setContracts(d.contracts);
      setProjects(d.projects);
      setActivities(
        d.activities
          .map((a) => ({
            ...a,
            pendingDays: computePendingDays(a.gregorianDate, a.completedDate, closedMap.has(a.executionStatusId)),
          }))
          .sort((a, b) => b.gregorianDate.localeCompare(a.gregorianDate))
      );
      setInvoices(d.invoices.map(normalizeInvoice).sort((a, b) => b.issueDate.localeCompare(a.issueDate)));
      setInvoicePayments([...d.invoicePayments].sort((a, b) => b.paymentDate.localeCompare(a.paymentDate)));
      setImportBatches(d.importBatches);
      setDailyReports([...d.dailyReports].sort((a, b) => b.gregorianDate.localeCompare(a.gregorianDate)));
      setDocuments([...d.documents].sort((a, b) => b.uploadedDate.localeCompare(a.uploadedDate)));
      setMeetings([...d.meetings].sort((a, b) => b.gregorianDate.localeCompare(a.gregorianDate)));
      setEvents([...d.events].sort((a, b) => b.eventDate.localeCompare(a.eventDate)));
      setNotifications(d.notifications);
      setSystemSettings(d.systemSettings);
    } catch (error) {
      console.error('Error loading local workspace:', error);
      setDataError('خطا در بارگذاری داده‌های سامانه. لطفاً مجدداً تلاش کنید.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  const loadWorkspaceData = useCallback(async (currentUser: User, currentProfile: UserProfile) => {
    setLoadingData(true);
    setDataError(null);
    try {
      const fetchOrgCol = async <T,>(colName: string, maxItems = 250): Promise<T[]> => {
        try {
          const q = query(collection(db, colName), where('orgId', '==', ORG_ID), limit(maxItems));
          const snap = await getDocs(q);
          return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, colName);
        }
      };

      const fetchNotifications = async (): Promise<NotificationItem[]> => {
        try {
          const q =
            currentProfile.role === 'admin'
              ? query(collection(db, 'tbl_Notifications'), limit(100))
              : query(
                  collection(db, 'tbl_Notifications'),
                  where('recipientUid', '==', currentUser.uid),
                  limit(100)
                );
          const snap = await getDocs(q);
          return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as NotificationItem);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'tbl_Notifications');
        }
      };

      const [
        lkpRes,
        empResRaw,
        cntRes,
        prjRes,
        actRes,
        invResRaw,
        payRes,
        batRes,
        drRes,
        docRes,
        mtgRes,
        evtRes,
        notRes,
      ] = await Promise.all([
        fetchOrgCol<LookupItem>('lkp_Items', 300),
        fetchOrgCol<Employee>('tbl_Employees', 150),
        fetchOrgCol<Contract>('tbl_Contracts', 150),
        fetchOrgCol<Project>('tbl_Projects', 150),
        fetchOrgCol<Activity>('tbl_Activities', 300),
        fetchOrgCol<Invoice>('tbl_Invoices', 200),
        fetchOrgCol<InvoicePayment>('tbl_InvoicePayments', 300),
        fetchOrgCol<ImportBatch>('tbl_ImportBatches', 100),
        fetchOrgCol<DailyReport>('tbl_DailyReports', 200),
        fetchOrgCol<DocumentRecord>('tbl_Documents', 200),
        fetchOrgCol<MeetingRecord>('tbl_Meetings', 150),
        fetchOrgCol<EventRecord>('tbl_Events', 100),
        fetchNotifications(),
      ]);

      const empRes = empResRaw.map(normalizeEmployee);
      const invRes = invResRaw.map(normalizeInvoice);

      // Attach linked employee permissions onto current profile if available
      const linkedEmp = empRes.find(
        (e) => e.id === currentProfile.employeeId || e.linkedUid === currentUser.uid
      );
      if (linkedEmp && currentProfile.role !== 'admin') {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                employeeId: linkedEmp.id,
                internalUnitId: linkedEmp.internalUnitId,
                permissions: linkedEmp.permissions,
                delegationRank: linkedEmp.delegationRank,
                username: linkedEmp.username,
              }
            : prev
        );
      }

      const closedMap = new Set(
        lkpRes
          .filter((l) => l.tableKey === 'lkp_ExecutionStatuses' && l.isClosed)
          .map((l) => l.id)
      );

      const normalizedActs = actRes.map((a) => ({
        ...a,
        pendingDays: computePendingDays(a.gregorianDate, a.completedDate, closedMap.has(a.executionStatusId)),
      }));

      const sortedLookups = lkpRes.sort((a, b) => a.sortOrder - b.sortOrder);
      const sortedActs = normalizedActs.sort((a, b) => b.gregorianDate.localeCompare(a.gregorianDate));
      const sortedInvs = invRes.sort((a, b) => b.issueDate.localeCompare(a.issueDate));
      const sortedPays = payRes.sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
      const sortedReports = drRes.sort((a, b) => b.gregorianDate.localeCompare(a.gregorianDate));
      const sortedDocs = docRes.sort((a, b) => b.uploadedDate.localeCompare(a.uploadedDate));
      const sortedMtgs = mtgRes.sort((a, b) => b.gregorianDate.localeCompare(a.gregorianDate));
      const sortedEvts = evtRes.sort((a, b) => b.eventDate.localeCompare(a.eventDate));

      setLookups(sortedLookups);
      setEmployees(empRes);
      setContracts(cntRes);
      setProjects(prjRes);
      setActivities(sortedActs);
      setInvoices(sortedInvs);
      setInvoicePayments(sortedPays);
      setImportBatches(batRes);
      setDailyReports(sortedReports);
      setDocuments(sortedDocs);
      setMeetings(sortedMtgs);
      setEvents(sortedEvts);
      setNotifications(notRes);

      let loadedSettings: SystemSetting | null = null;
      try {
        const settingSnap = await getDoc(doc(db, 'tbl_SystemSettings', 'seed_v1'));
        if (settingSnap.exists()) {
          loadedSettings = { id: settingSnap.id, ...settingSnap.data() } as SystemSetting;
          setSystemSettings(loadedSettings);
        }
      } catch {
        // Non-admin might only see non-restricted setting
      }

      if (currentProfile.role === 'admin') {
        try {
          const profSnap = await getDocs(query(collection(db, 'userProfiles'), limit(100)));
          setAllProfiles(profSnap.docs.map((d) => d.data() as UserProfile));
        } catch {
          // ignore
        }

        // Sync Firestore workspace mirror and admin-stored hashed credentials to Express server
        try {
          const idToken = await currentUser.getIdToken();
          const authHeaders = {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          };

          void fetch('/api/workspace/sync', {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({
              lookups: sortedLookups,
              employees: empRes,
              contracts: cntRes,
              projects: prjRes,
              activities: sortedActs,
              invoices: sortedInvs,
              invoicePayments: sortedPays,
              importBatches: batRes,
              dailyReports: sortedReports,
              documents: sortedDocs,
              meetings: sortedMtgs,
              events: sortedEvts,
              notifications: notRes,
              systemSettings: loadedSettings || undefined,
            }),
          });

          const credSnap = await getDocs(query(collection(db, 'tbl_UserCredentials'), limit(200)));
          if (!credSnap.empty) {
            const creds = credSnap.docs.map((d) => d.data());
            void fetch('/api/auth/sync-credentials', {
              method: 'POST',
              headers: authHeaders,
              body: JSON.stringify({ credentials: creds }),
            });
          }
        } catch {
          // Non-fatal background sync
        }
      }
    } catch (error) {
      console.error('Error loading workspace:', error);
      setDataError('خطا در بارگذاری داده‌های سامانه. لطفاً اتصال اینترنت یا دسترسی حساب خود را بررسی کنید.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        if (!localTokenRef.current) {
          setProfile(null);
        }
        setAuthReady(true);
        return;
      }

      // Google sign-in takes precedence over local session
      localTokenRef.current = null;
      setLocalToken(null);

      try {
        const profileRef = doc(db, 'userProfiles', firebaseUser.uid);
        const profileSnap = await getDoc(profileRef);
        let activeProfile: UserProfile;

        if (!profileSnap.exists()) {
          const isBootstrap = (firebaseUser.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
          const nowIso = new Date().toISOString();
          activeProfile = {
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: firebaseUser.displayName || (isBootstrap ? 'دکتر سعید خیری' : 'کاربر سازمانی'),
            role: isBootstrap ? 'admin' : 'employee',
            employeeId: isBootstrap ? 'emp_1' : '',
            internalUnitId: isBootstrap ? 'unit_2' : 'unit_1',
            orgId: ORG_ID,
            isActive: true,
            telegramChatId: '',
            dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          await setDoc(profileRef, activeProfile);
        } else {
          activeProfile = profileSnap.data() as UserProfile;
        }

        activeProfile = { ...activeProfile, authMode: 'google' };
        setProfile(activeProfile);
        setAuthReady(true);

        if (activeProfile.role === 'admin') {
          try {
            await writeSeedDataOnce(firebaseUser.uid, false);
          } catch (seedErr) {
            console.error('Seed check error:', seedErr);
          }
        }

        await loadWorkspaceData(firebaseUser, activeProfile);
      } catch (err) {
        console.error('Auth bootstrap error:', err);
        setDataError('خطا در آماده‌سازی پروفایل کاربری.');
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [loadWorkspaceData, writeSeedDataOnce]);

  const loginWithCredentials = useCallback(
    async (username: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: username.trim(), password }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          token?: string;
          profile?: UserProfile;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.token || !data.profile) {
          return { ok: false, error: data.error || 'نام کاربری یا رمز عبور نادرست است.' };
        }
        localTokenRef.current = data.token;
        setLocalToken(data.token);
        setProfile({ ...data.profile, authMode: 'local' });
        setAuthReady(true);
        await loadLocalWorkspaceData(data.token);
        return { ok: true };
      } catch {
        return { ok: false, error: 'امکان برقراری ارتباط با سرور احراز هویت وجود ندارد.' };
      }
    },
    [loadLocalWorkspaceData]
  );

  const claimInitialAdmin = useCallback(
    async (password: string, displayName?: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/claim-admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password, displayName }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          token?: string;
          profile?: UserProfile;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.token || !data.profile) {
          return { ok: false, error: data.error || 'خطا در راه‌اندازی رمز عبور مدیر سیستم.' };
        }
        localTokenRef.current = data.token;
        setLocalToken(data.token);
        setProfile({ ...data.profile, authMode: 'local' });
        setAuthReady(true);
        await loadLocalWorkspaceData(data.token);
        return { ok: true };
      } catch {
        return { ok: false, error: 'خطا در ارتباط با سرور.' };
      }
    },
    [loadLocalWorkspaceData]
  );

  const signOutSession = useCallback(async () => {
    localTokenRef.current = null;
    setLocalToken(null);
    setProfile(null);
    if (auth.currentUser) {
      await logOut();
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (user && profile) {
      await loadWorkspaceData(user, profile);
    } else if (localTokenRef.current) {
      await loadLocalWorkspaceData(localTokenRef.current);
    }
  }, [user, profile, loadWorkspaceData, loadLocalWorkspaceData]);

  const reseedWorkspace = useCallback(async () => {
    if (!profile || profile.role !== 'admin') return;
    if (!user) {
      showToast('بازنشانی داده‌های نمونه ابری در نشست گوگل مدیر فعال است.', 'info');
      return;
    }
    setLoadingData(true);
    try {
      await writeSeedDataOnce(user.uid, true);
      await loadWorkspaceData(user, profile);
      showToast('داده‌های نمونه فارسی با موفقیت بازنشانی شدند.');
    } catch {
      showToast('خطا در بازنشانی داده‌های نمونه.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [user, profile, writeSeedDataOnce, loadWorkspaceData, showToast]);

  const effectiveRole: UserRole = profile?.role || 'employee';

  const currentEmployeeRecord = useMemo(
    () =>
      employees.find(
        (e) =>
          (profile?.employeeId && e.id === profile.employeeId) ||
          (profile?.username && e.username.toLowerCase() === profile.username.toLowerCase()) ||
          (profile?.uid && e.linkedUid === profile.uid)
      ) || null,
    [employees, profile]
  );

  const effectiveDelegationRank = useMemo(() => {
    if (effectiveRole === 'admin') return 1;
    return (
      currentEmployeeRecord?.delegationRank ??
      profile?.delegationRank ??
      ROLE_DELEGATION_RANK[effectiveRole]
    );
  }, [effectiveRole, currentEmployeeRecord, profile]);

  const effectivePermissions = useMemo<PermissionKey[]>(() => {
    if (effectiveRole === 'admin') return [...ALL_PERMISSIONS];
    if (currentEmployeeRecord?.permissions && currentEmployeeRecord.permissions.length > 0) {
      return currentEmployeeRecord.permissions;
    }
    if (profile?.permissions && profile.permissions.length > 0) {
      return profile.permissions;
    }
    return [...ROLE_DEFAULT_PERMISSIONS[effectiveRole]];
  }, [effectiveRole, currentEmployeeRecord, profile]);

  const hasPermission = useCallback(
    (perm: PermissionKey) => effectiveRole === 'admin' || effectivePermissions.includes(perm),
    [effectiveRole, effectivePermissions]
  );

  const canAccessTab = useCallback(
    (tab: NavTab) => hasPermission(TAB_REQUIRED_PERMISSION[tab]),
    [hasPermission]
  );

  const canManageAll = effectiveRole === 'admin';
  const canManageUnit = effectiveRole === 'admin' || effectiveRole === 'unit_manager';
  const canManageFinance =
    effectiveRole === 'admin' || effectiveRole === 'finance' || hasPermission('manage_finance');

  const canDelegateToEmployee = useCallback(
    (target: Employee): boolean => {
      if (!hasPermission('delegate_tasks')) return false;
      if (!target.isActive) return false;
      if (effectiveRole === 'admin') return true;
      const targetRank = target.delegationRank ?? ROLE_DELEGATION_RANK[target.role];
      // Cannot delegate upward to a higher authority rank
      if (targetRank < effectiveDelegationRank) return false;
      if (effectiveRole === 'unit_manager') {
        const myUnit = currentEmployeeRecord?.internalUnitId || profile?.internalUnitId || '';
        // Unit manager can delegate to own unit or strictly lower ranks
        return target.internalUnitId === myUnit || targetRank > effectiveDelegationRank;
      }
      return targetRank >= effectiveDelegationRank;
    },
    [hasPermission, effectiveRole, effectiveDelegationRank, currentEmployeeRecord, profile]
  );

  const getDelegatableEmployees = useCallback(
    () => employees.filter((e) => canDelegateToEmployee(e)),
    [employees, canDelegateToEmployee]
  );

  // Role-scoped views of activities, invoices, dailyReports for non-admin Google sessions as well
  const scopedActivities = useMemo(() => {
    if (effectiveRole === 'admin') return activities;
    const myEmpId = currentEmployeeRecord?.id || profile?.employeeId || '';
    const myUnitId = currentEmployeeRecord?.internalUnitId || profile?.internalUnitId || '';
    if (effectiveRole === 'unit_manager') {
      return activities.filter(
        (a) =>
          a.internalUnitId === myUnitId ||
          a.employeeId === myEmpId ||
          a.delegatorEmployeeId === myEmpId ||
          a.createdByUid === profile?.uid
      );
    }
    return activities.filter(
      (a) =>
        a.employeeId === myEmpId ||
        a.delegatorEmployeeId === myEmpId ||
        a.createdByUid === profile?.uid ||
        a.delegationHistory.some((h) => h.toEmployeeId === myEmpId || h.fromEmployeeId === myEmpId)
    );
  }, [activities, effectiveRole, currentEmployeeRecord, profile]);

  const scopedDailyReports = useMemo(() => {
    if (effectiveRole === 'admin') return dailyReports;
    const myEmpId = currentEmployeeRecord?.id || profile?.employeeId || '';
    const myUnitId = currentEmployeeRecord?.internalUnitId || profile?.internalUnitId || '';
    if (effectiveRole === 'unit_manager') {
      return dailyReports.filter((r) => r.internalUnitId === myUnitId || r.employeeId === myEmpId);
    }
    return dailyReports.filter((r) => r.employeeId === myEmpId || r.authorUid === profile?.uid);
  }, [dailyReports, effectiveRole, currentEmployeeRecord, profile]);

  const scopedInvoices = useMemo(
    () => (hasPermission('view_finance') ? invoices : []),
    [invoices, hasPermission]
  );

  const scopedPayments = useMemo(
    () => (hasPermission('view_finance') ? invoicePayments : []),
    [invoicePayments, hasPermission]
  );

  const lookupMap = useMemo(() => {
    const m = new Map<string, LookupItem>();
    for (const item of lookups) m.set(item.id, item);
    return m;
  }, [lookups]);

  const employeeMap = useMemo(() => {
    const m = new Map<string, Employee>();
    for (const e of employees) m.set(e.id, e);
    return m;
  }, [employees]);

  const projectMap = useMemo(() => {
    const m = new Map<string, Project>();
    for (const p of projects) m.set(p.id, p);
    return m;
  }, [projects]);

  const contractMap = useMemo(() => {
    const m = new Map<string, Contract>();
    for (const c of contracts) m.set(c.id, c);
    return m;
  }, [contracts]);

  const getLookupTitle = useCallback((id: string) => lookupMap.get(id)?.title || '—', [lookupMap]);
  const getLookupList = useCallback(
    (tableKey: LookupTableKey) =>
      lookups.filter((l) => l.tableKey === tableKey).sort((a, b) => a.sortOrder - b.sortOrder),
    [lookups]
  );
  const getEmployeeName = useCallback((id: string) => employeeMap.get(id)?.fullName || '—', [employeeMap]);
  const getProjectTitle = useCallback((id: string) => projectMap.get(id)?.title || '—', [projectMap]);
  const getContractTitle = useCallback((id: string) => contractMap.get(id)?.title || '—', [contractMap]);
  const isStatusClosed = useCallback((statusId: string) => Boolean(lookupMap.get(statusId)?.isClosed), [lookupMap]);

  const updateDashboardWidgets = useCallback(
    async (widgets: string[]) => {
      if (!profile) return;
      const updatedAt = new Date().toISOString();
      const next: UserProfile = { ...profile, dashboardWidgets: widgets, updatedAt };
      if (authMode === 'local') {
        await callServerMutate('updateDashboardWidgets', { widgets });
        setProfile(next);
        showToast('چیدمان شخصی داشبورد ذخیره شد.');
        return;
      }
      if (!user) return;
      try {
        await updateDoc(doc(db, 'userProfiles', user.uid), {
          dashboardWidgets: widgets,
          updatedAt,
        });
        setProfile(next);
        showToast('چیدمان شخصی داشبورد ذخیره شد.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `userProfiles/${user.uid}`);
      }
    },
    [authMode, user, profile, callServerMutate, showToast]
  );

  const updateUserRole = useCallback(
    async (uid: string, role: UserRole, internalUnitId?: string) => {
      if (!canManageAll) return;
      const updatedAt = new Date().toISOString();
      const target = allProfiles.find((p) => p.uid === uid);
      if (!target) return;
      const nextProfile: UserProfile = {
        ...target,
        role,
        internalUnitId: internalUnitId ?? target.internalUnitId,
        updatedAt,
      };
      if (authMode === 'local') {
        setAllProfiles((prev) => prev.map((p) => (p.uid === uid ? nextProfile : p)));
        showToast('نقش و سطح دسترسی کاربر به‌روزرسانی شد.');
        return;
      }
      try {
        await setDoc(doc(db, 'userProfiles', uid), nextProfile);
        setAllProfiles((prev) => prev.map((p) => (p.uid === uid ? nextProfile : p)));
        if (profile?.uid === uid) setProfile(nextProfile);
        showToast('نقش و سطح دسترسی کاربر به‌روزرسانی شد.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `userProfiles/${uid}`);
      }
    },
    [authMode, canManageAll, allProfiles, profile, showToast]
  );

  const pushNotification = useCallback(
    async (payload: Omit<NotificationItem, 'id' | 'orgId' | 'createdAtShamsi' | 'isRead'>) => {
      const id = makeId('not');
      const full: NotificationItem = {
        ...payload,
        id,
        isRead: false,
        createdAtShamsi: todayShamsi(),
        orgId: ORG_ID,
      };
      if (authMode === 'local') {
        await callServerMutate('pushNotification', { item: full });
        setNotifications((prev) => [full, ...prev]);
        return;
      }
      const { id: _ignore, ...data } = full;
      try {
        await setDoc(doc(db, 'tbl_Notifications', id), data);
        setNotifications((prev) => [full, ...prev]);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `tbl_Notifications/${id}`);
      }
    },
    [authMode, callServerMutate]
  );

  const saveActivity = useCallback(
    async (input: Partial<Activity> & { id?: string }): Promise<Activity> => {
      if (!profile) throw new Error('کاربر احراز هویت نشده است.');
      const isNew = !input.id;
      const id = input.id || makeId('act');
      const existingAct = activities.find((a) => a.id === id);

      // Client-side delegation level guard
      if (existingAct && input.employeeId && input.employeeId !== existingAct.employeeId) {
        const targetEmp = employees.find((e) => e.id === input.employeeId);
        if (!targetEmp || !canDelegateToEmployee(targetEmp)) {
          showToast('ارجاع وظیفه به این سطح سازمانی خارج از مجوز نقش شما است.', 'error');
          throw new Error('Delegation not permitted');
        }
      }

      const gDate = input.gregorianDate || existingAct?.gregorianDate || todayGregorian();
      const startTime = input.startTime ?? existingAct?.startTime ?? '08:30';
      const endTime = input.endTime ?? existingAct?.endTime ?? '12:00';
      const dur = computeDuration(startTime, endTime);
      const statusId = input.executionStatusId || existingAct?.executionStatusId || 'st_open';
      const closed = isStatusClosed(statusId);
      const completedDate = closed
        ? input.completedDate || existingAct?.completedDate || todayGregorian()
        : input.completedDate ?? '';

      const nextCode =
        input.activityCode ||
        existingAct?.activityCode ||
        `INW-${String(activities.length + 1).padStart(4, '0')}`;

      const full: Activity = {
        id,
        activityCode: nextCode,
        parentActivityId: input.parentActivityId ?? existingAct?.parentActivityId ?? '',
        gregorianDate: gDate,
        shamsiDate: gregorianToShamsi(gDate),
        actionDueDate: input.actionDueDate ?? existingAct?.actionDueDate ?? gDate,
        resultDueDate: input.resultDueDate ?? existingAct?.resultDueDate ?? gDate,
        completedDate,
        startTime,
        endTime,
        durationFormatted: dur.durationFormatted,
        durationHours: dur.durationHours,
        pendingDays: computePendingDays(gDate, completedDate, closed),
        workDescription: input.workDescription ?? existingAct?.workDescription ?? '',
        notes: input.notes ?? existingAct?.notes ?? '',
        sourceRecordUuid: input.sourceRecordUuid ?? existingAct?.sourceRecordUuid ?? `uuid-${id}`,
        importBatchId: input.importBatchId ?? existingAct?.importBatchId ?? '',
        employeeId: input.employeeId ?? existingAct?.employeeId ?? (profile.employeeId || employees[0]?.id || 'emp_1'),
        delegatorEmployeeId:
          input.delegatorEmployeeId ?? existingAct?.delegatorEmployeeId ?? (profile.employeeId || 'emp_1'),
        delegationLevel: input.delegationLevel ?? existingAct?.delegationLevel ?? 1,
        contractId: input.contractId ?? existingAct?.contractId ?? '',
        projectId: input.projectId ?? existingAct?.projectId ?? (projects[0]?.id || 'prj_1'),
        institutionId:
          input.institutionId ??
          existingAct?.institutionId ??
          (lookups.find((l) => l.tableKey === 'lkp_Institutions')?.id || ''),
        priorityId: input.priorityId ?? existingAct?.priorityId ?? 'prio_2',
        mainGroupId: input.mainGroupId ?? existingAct?.mainGroupId ?? 'mg_1',
        categoryId: input.categoryId ?? existingAct?.categoryId ?? 'cat_1',
        programTitleId: input.programTitleId ?? existingAct?.programTitleId ?? 'prog_1',
        activityTypeId: input.activityTypeId ?? existingAct?.activityTypeId ?? 'atype_1',
        platformId: input.platformId ?? existingAct?.platformId ?? 'plat_1',
        stakeholderId: input.stakeholderId ?? existingAct?.stakeholderId ?? 'stk_1',
        internalUnitId: input.internalUnitId ?? existingAct?.internalUnitId ?? (profile.internalUnitId || 'unit_1'),
        commMethodId: input.commMethodId ?? existingAct?.commMethodId ?? 'comm_1',
        executionStatusId: statusId,
        progressPercent: closed ? 100 : (input.progressPercent ?? existingAct?.progressPercent ?? 0),
        attachments: input.attachments ?? existingAct?.attachments ?? [],
        delegationHistory: input.delegationHistory ?? existingAct?.delegationHistory ?? [],
        progressReports: input.progressReports ?? existingAct?.progressReports ?? [],
        createdByUid: existingAct?.createdByUid || profile.uid,
        orgId: ORG_ID,
      };

      if (authMode === 'local') {
        await callServerMutate('saveActivity', { item: full });
        setActivities((prev) =>
          isNew ? [full, ...prev] : prev.map((item) => (item.id === id ? full : item))
        );
        showToast(isNew ? `وظیفه ${full.activityCode} ثبت شد.` : `تغییرات وظیفه ${full.activityCode} ذخیره شد.`);
        return full;
      }

      const { id: _id, ...payload } = full;
      try {
        await setDoc(doc(db, 'tbl_Activities', id), payload);
        setActivities((prev) =>
          isNew ? [full, ...prev] : prev.map((item) => (item.id === id ? full : item))
        );
        showToast(isNew ? `وظیفه ${full.activityCode} ثبت شد.` : `تغییرات وظیفه ${full.activityCode} ذخیره شد.`);
        return full;
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `tbl_Activities/${id}`);
      }
    },
    [authMode, profile, activities, employees, canDelegateToEmployee, projects, lookups, isStatusClosed, callServerMutate, showToast]
  );

  const deleteActivity = useCallback(
    async (id: string) => {
      if (authMode === 'local') {
        await callServerMutate('deleteActivity', { id });
        setActivities((prev) => prev.filter((a) => a.id !== id));
        showToast('وظیفه با موفقیت حذف شد.');
        return;
      }
      try {
        await deleteDoc(doc(db, 'tbl_Activities', id));
        setActivities((prev) => prev.filter((a) => a.id !== id));
        showToast('وظیفه با موفقیت حذف شد.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tbl_Activities/${id}`);
      }
    },
    [authMode, callServerMutate, showToast]
  );

  const importActivitiesFromExcel = useCallback(
    async (fileName: string, rows: Record<string, unknown>[]) => {
      if (!profile) throw new Error('Unauthorized');
      const existingUuids = new Set(activities.map((a) => a.sourceRecordUuid));
      const batchId = makeId('batch');
      let newCount = 0;
      let duplicateCount = 0;
      const inserted: Activity[] = [];

      let seq = activities.length + 1;

      for (const row of rows.slice(0, 120)) {
        const uuidRaw = String(row['SourceRecordUUID'] || row['UUID'] || '').trim();
        const uuid = uuidRaw || `uuid-imp-${fileName.slice(0, 12)}-${seq}`;
        if (existingUuids.has(uuid)) {
          duplicateCount++;
          continue;
        }
        existingUuids.add(uuid);

        const id = makeId('act');
        const gDate = String(row['GregorianDate'] || row['تاریخ'] || todayGregorian()).slice(0, 10);
        const startT = String(row['StartTime'] || '08:30').slice(0, 5);
        const endT = String(row['EndTime'] || '11:30').slice(0, 5);
        const dur = computeDuration(startT, endT);
        const code = String(row['ActivityCode'] || `INW-${String(seq).padStart(4, '0')}`);
        const desc = String(row['WorkDescription'] || row['شرح فعالیت'] || 'فعالیت ایمپورت‌شده از اکسل').slice(0, 900);
        seq++;

        const act: Activity = {
          id,
          activityCode: code,
          parentActivityId: '',
          gregorianDate: /^\d{4}-\d{2}-\d{2}$/.test(gDate) ? gDate : todayGregorian(),
          shamsiDate: gregorianToShamsi(/^\d{4}-\d{2}-\d{2}$/.test(gDate) ? gDate : todayGregorian()),
          actionDueDate: todayGregorian(),
          resultDueDate: todayGregorian(),
          completedDate: '',
          startTime: startT,
          endTime: endT,
          durationFormatted: dur.durationFormatted,
          durationHours: dur.durationHours,
          pendingDays: 0,
          workDescription: desc,
          notes: String(row['Notes'] || row['توضیحات'] || '').slice(0, 1500),
          sourceRecordUuid: uuid,
          importBatchId: batchId,
          employeeId: employees[0]?.id || 'emp_1',
          delegatorEmployeeId: profile.employeeId || 'emp_1',
          delegationLevel: 1,
          contractId: contracts[0]?.id || '',
          projectId: projects[0]?.id || 'prj_1',
          institutionId: lookups.find((l) => l.tableKey === 'lkp_Institutions')?.id || 'inst_1',
          priorityId: 'prio_3',
          mainGroupId: 'mg_1',
          categoryId: 'cat_1',
          programTitleId: 'prog_1',
          activityTypeId: 'atype_1',
          platformId: 'plat_1',
          stakeholderId: 'stk_1',
          internalUnitId: 'unit_1',
          commMethodId: 'comm_1',
          executionStatusId: 'st_open',
          progressPercent: 0,
          attachments: [],
          delegationHistory: [],
          progressReports: [],
          createdByUid: profile.uid,
          orgId: ORG_ID,
        };
        inserted.push(act);
        newCount++;
      }

      const uploaderEmp = employees.find((e) => e.id === profile.employeeId);
      const batchLog: ImportBatch = {
        id: batchId,
        fileName: fileName.slice(0, 180),
        uploaderPersonnelCode: uploaderEmp?.personnelCode || '1001',
        uploaderName: profile.displayName || 'مدیر سامانه',
        importedAt: todayShamsi(),
        newRecordsCount: newCount,
        duplicateRecordsCount: duplicateCount,
        notes: `ایمپورت اکسل با کنترل یکتایی (${newCount} جدید، ${duplicateCount} تکراری)`,
        orgId: ORG_ID,
      };

      if (authMode === 'local') {
        await callServerMutate('importActivities', { inserted, batchLog });
        setActivities((prev) => [...inserted, ...prev]);
        setImportBatches((prev) => [batchLog, ...prev]);
        showToast(`ایمپورت انجام شد: ${newCount} رکورد جدید ثبت و ${duplicateCount} رکورد تکراری نادیده گرفته شد.`);
        return { newCount, duplicateCount };
      }

      const fsBatch = writeBatch(db);
      for (const act of inserted) {
        const { id: _ignore, ...payload } = act;
        fsBatch.set(doc(db, 'tbl_Activities', act.id), payload);
      }
      const { id: _bid, ...batchPayload } = batchLog;
      fsBatch.set(doc(db, 'tbl_ImportBatches', batchId), batchPayload);

      try {
        await fsBatch.commit();
        setActivities((prev) => [...inserted, ...prev]);
        setImportBatches((prev) => [batchLog, ...prev]);
        showToast(`ایمپورت انجام شد: ${newCount} رکورد جدید ثبت و ${duplicateCount} رکورد تکراری نادیده گرفته شد.`);
        return { newCount, duplicateCount };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'tbl_ImportBatches');
      }
    },
    [authMode, profile, activities, employees, contracts, projects, lookups, callServerMutate, showToast]
  );

  const saveProject = useCallback(
    async (input: Partial<Project> & { id?: string }) => {
      const isNew = !input.id;
      const id = input.id || makeId('prj');
      const existing = projects.find((p) => p.id === id);
      const full: Project = {
        id,
        projectCode: input.projectCode || existing?.projectCode || `PRJ-${String(projects.length + 1).padStart(2, '0')}`,
        title: input.title || existing?.title || '',
        projectType: input.projectType || existing?.projectType || 'contractual',
        contractId: input.contractId ?? existing?.contractId ?? '',
        institutionId: input.institutionId ?? existing?.institutionId ?? '',
        managerEmployeeId: input.managerEmployeeId ?? existing?.managerEmployeeId ?? '',
        orgId: ORG_ID,
      };
      if (authMode === 'local') {
        await callServerMutate('saveProject', { item: full });
        setProjects((prev) => (isNew ? [full, ...prev] : prev.map((p) => (p.id === id ? full : p))));
        showToast(isNew ? 'پروژه جدید ثبت شد.' : 'اطلاعات پروژه به‌روزرسانی شد.');
        return;
      }
      const { id: _id, ...payload } = full;
      try {
        await setDoc(doc(db, 'tbl_Projects', id), payload);
        setProjects((prev) => (isNew ? [full, ...prev] : prev.map((p) => (p.id === id ? full : p))));
        showToast(isNew ? 'پروژه جدید ثبت شد.' : 'اطلاعات پروژه به‌روزرسانی شد.');
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `tbl_Projects/${id}`);
      }
    },
    [authMode, projects, callServerMutate, showToast]
  );

  const deleteProject = useCallback(
    async (id: string) => {
      if (authMode === 'local') {
        await callServerMutate('deleteProject', { id });
        setProjects((prev) => prev.filter((p) => p.id !== id));
        showToast('پروژه حذف شد.');
        return;
      }
      try {
        await deleteDoc(doc(db, 'tbl_Projects', id));
        setProjects((prev) => prev.filter((p) => p.id !== id));
        showToast('پروژه حذف شد.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tbl_Projects/${id}`);
      }
    },
    [authMode, callServerMutate, showToast]
  );

  const saveContract = useCallback(
    async (input: Partial<Contract> & { id?: string }) => {
      const isNew = !input.id;
      const id = input.id || makeId('cnt');
      const existing = contracts.find((c) => c.id === id);
      const full: Contract = {
        id,
        contractCode: input.contractCode || existing?.contractCode || `CNT-${String(contracts.length + 1).padStart(3, '0')}`,
        title: input.title || existing?.title || '',
        institutionId: input.institutionId ?? existing?.institutionId ?? '',
        startDate: input.startDate || existing?.startDate || todayGregorian(),
        endDate: input.endDate || existing?.endDate || todayGregorian(),
        totalAmountRial: Number(input.totalAmountRial ?? existing?.totalAmountRial ?? 0),
        orgId: ORG_ID,
      };
      if (authMode === 'local') {
        await callServerMutate('saveContract', { item: full });
        setContracts((prev) => (isNew ? [full, ...prev] : prev.map((c) => (c.id === id ? full : c))));
        showToast(isNew ? 'قرارداد جدید ثبت شد.' : 'قرارداد به‌روزرسانی شد.');
        return;
      }
      const { id: _id, ...payload } = full;
      try {
        await setDoc(doc(db, 'tbl_Contracts', id), payload);
        setContracts((prev) => (isNew ? [full, ...prev] : prev.map((c) => (c.id === id ? full : c))));
        showToast(isNew ? 'قرارداد جدید ثبت شد.' : 'قرارداد به‌روزرسانی شد.');
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `tbl_Contracts/${id}`);
      }
    },
    [authMode, contracts, callServerMutate, showToast]
  );

  const deleteContract = useCallback(
    async (id: string) => {
      if (authMode === 'local') {
        await callServerMutate('deleteContract', { id });
        setContracts((prev) => prev.filter((c) => c.id !== id));
        showToast('قرارداد حذف شد.');
        return;
      }
      try {
        await deleteDoc(doc(db, 'tbl_Contracts', id));
        setContracts((prev) => prev.filter((c) => c.id !== id));
        showToast('قرارداد حذف شد.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tbl_Contracts/${id}`);
      }
    },
    [authMode, callServerMutate, showToast]
  );

  const saveEmployee = useCallback(
    async (
      input: Partial<Employee> & { id?: string; password?: string }
    ): Promise<{ ok: boolean; error?: string }> => {
      const isNew = !input.id;
      const id = input.id || makeId('emp');
      const existing = employees.find((e) => e.id === id);
      const role: UserRole = input.role || existing?.role || 'employee';
      const username = (input.username ?? existing?.username ?? '').trim().toLowerCase();
      const permissions =
        role === 'admin'
          ? [...ALL_PERMISSIONS]
          : input.permissions && input.permissions.length > 0
            ? input.permissions
            : existing?.permissions && existing.permissions.length > 0
              ? existing.permissions
              : [...ROLE_DEFAULT_PERMISSIONS[role]];
      const delegationRank =
        typeof input.delegationRank === 'number'
          ? input.delegationRank
          : existing?.delegationRank ?? ROLE_DELEGATION_RANK[role];

      let hasAccount = existing?.hasAccount ?? false;

      // If username is configured and password is supplied (or updating an existing account), provision via server scrypt API
      if (username && (input.password?.trim() || hasAccount)) {
        try {
          const authHeaders = await getAuthHeader();
          const res = await fetch('/api/auth/accounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body: JSON.stringify({
              username,
              password: input.password || '',
              employeeId: id,
              fullName: input.fullName || existing?.fullName || username,
              role,
              internalUnitId: input.internalUnitId ?? existing?.internalUnitId ?? 'unit_1',
              delegationRank,
              permissions,
              isActive: input.isActive ?? existing?.isActive ?? true,
            }),
          });
          const accJson = (await res.json()) as {
            ok?: boolean;
            error?: string;
            credentialRecord?: Record<string, unknown>;
          };
          if (!res.ok || !accJson.ok) {
            const errMsg = accJson.error || 'خطا در ایجاد یا بروزرسانی حساب کاربری.';
            showToast(errMsg, 'error');
            return { ok: false, error: errMsg };
          }
          hasAccount = true;

          // Persist salted scrypt hash in admin-only Firestore tbl_UserCredentials if signed in via Google
          if (authMode === 'google' && accJson.credentialRecord) {
            const credDocId = `cred_${username.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
            await setDoc(doc(db, 'tbl_UserCredentials', credDocId), accJson.credentialRecord);
          }
        } catch {
          const errMsg = 'خطا در ارتباط با سرور احراز هویت جهت ثبت رمز عبور.';
          showToast(errMsg, 'error');
          return { ok: false, error: errMsg };
        }
      }

      const full: Employee = {
        id,
        personnelCode: input.personnelCode || existing?.personnelCode || String(1000 + employees.length + 1),
        fullName: input.fullName || existing?.fullName || '',
        jobTitle: input.jobTitle || existing?.jobTitle || '',
        internalUnitId: input.internalUnitId ?? existing?.internalUnitId ?? 'unit_1',
        role,
        delegationRank,
        username,
        hasAccount,
        permissions,
        isActive: input.isActive ?? existing?.isActive ?? true,
        linkedUid: input.linkedUid ?? existing?.linkedUid ?? '',
        orgId: ORG_ID,
      };

      if (authMode === 'local') {
        await callServerMutate('saveEmployee', { item: full });
        setEmployees((prev) => (isNew ? [full, ...prev] : prev.map((e) => (e.id === id ? full : e))));
        showToast(isNew ? 'کارمند و سطح دسترسی جدید ثبت شد.' : 'اطلاعات و دسترسی کارمند به‌روزرسانی شد.');
        return { ok: true };
      }

      const { id: _id, ...payload } = full;
      try {
        await setDoc(doc(db, 'tbl_Employees', id), payload);
        setEmployees((prev) => (isNew ? [full, ...prev] : prev.map((e) => (e.id === id ? full : e))));
        // Keep server employee mirror fresh for local logins
        void getAuthHeader().then((h) =>
          fetch('/api/workspace/mutate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...h },
            body: JSON.stringify({ action: 'saveEmployee', payload: { item: full } }),
          })
        );
        showToast(isNew ? 'کارمند و حساب کاربری با موفقیت ثبت شد.' : 'اطلاعات و سطح دسترسی کارمند به‌روزرسانی شد.');
        return { ok: true };
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `tbl_Employees/${id}`);
      }
    },
    [authMode, employees, getAuthHeader, callServerMutate, showToast]
  );

  const deleteEmployee = useCallback(
    async (id: string) => {
      const target = employees.find((e) => e.id === id);
      if (target?.username && target.username !== 'admin') {
        const headers = await getAuthHeader();
        void fetch(`/api/auth/accounts/${encodeURIComponent(target.username)}`, {
          method: 'DELETE',
          headers,
        });
      }
      if (authMode === 'local') {
        await callServerMutate('deleteEmployee', { id });
        setEmployees((prev) => prev.filter((e) => e.id !== id));
        showToast('رکورد کارمند حذف شد.');
        return;
      }
      try {
        await deleteDoc(doc(db, 'tbl_Employees', id));
        if (target?.username && target.username !== 'admin') {
          const credDocId = `cred_${target.username.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
          void deleteDoc(doc(db, 'tbl_UserCredentials', credDocId)).catch(() => {});
        }
        setEmployees((prev) => prev.filter((e) => e.id !== id));
        showToast('رکورد کارمند حذف شد.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tbl_Employees/${id}`);
      }
    },
    [authMode, employees, getAuthHeader, callServerMutate, showToast]
  );

  const computeInvoiceState = (
    amountRial: number,
    payments: InvoicePayment[],
    actionDate: string
  ): { totalPrepayment: number; remainingBalance: number; paymentStatus: PaymentStatus; latestPaymentDate: string } => {
    const totalPrepayment = payments.reduce((sum, p) => sum + Number(p.paymentAmountRial || 0), 0);
    const remainingBalance = Math.max(0, amountRial - totalPrepayment);
    const latestPaymentDate =
      payments.length > 0
        ? [...payments].sort((a, b) => b.paymentDate.localeCompare(a.paymentDate))[0].paymentDate
        : '';
    let paymentStatus: PaymentStatus = 'unpaid';
    if (remainingBalance <= 0 && amountRial > 0) {
      paymentStatus = 'paid';
    } else if (totalPrepayment > 0) {
      paymentStatus = 'partial';
    } else if (actionDate && actionDate < todayGregorian()) {
      paymentStatus = 'overdue';
    }
    return { totalPrepayment, remainingBalance, paymentStatus, latestPaymentDate };
  };

  const persistInvoiceRecord = useCallback(
    async (full: Invoice, isNew: boolean) => {
      if (authMode === 'local') {
        await callServerMutate('saveInvoice', { item: full });
        setInvoices((prev) => (isNew ? [full, ...prev] : prev.map((i) => (i.id === full.id ? full : i))));
        return;
      }
      const { id: _id, ...payload } = full;
      try {
        await setDoc(doc(db, 'tbl_Invoices', full.id), payload);
        setInvoices((prev) => (isNew ? [full, ...prev] : prev.map((i) => (i.id === full.id ? full : i))));
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `tbl_Invoices/${full.id}`);
      }
    },
    [authMode, callServerMutate]
  );

  const saveInvoice = useCallback(
    async (input: Partial<Invoice> & { id?: string }) => {
      const isNew = !input.id;
      const id = input.id || makeId('inv');
      const existing = invoices.find((i) => i.id === id);
      const amountRial = Number(input.amountRial ?? existing?.amountRial ?? 0);
      const actionDate = input.actionDate ?? existing?.actionDate ?? todayGregorian();
      const relatedPays = invoicePayments.filter((p) => p.invoiceId === id);
      const calc = computeInvoiceState(amountRial, relatedPays, actionDate);
      const actor = profile?.displayName || 'کاربر سیستم';

      const prevLogs = existing?.changeLogs ?? [];
      const newLogs: InvoiceChangeLog[] = [];
      if (isNew) {
        newLogs.push({
          id: makeId('cl'),
          dateShamsi: todayShamsi(),
          time: currentTimeHHMM(),
          actorName: actor,
          actionType: 'created',
          fieldLabel: 'ثبت فاکتور جدید',
          previousValue: '—',
          newValue: formatRial(amountRial),
          note: input.invoiceDescription || 'ایجاد اولیه فاکتور',
        });
      } else if (existing) {
        if (existing.amountRial !== amountRial) {
          newLogs.push({
            id: makeId('cl'),
            dateShamsi: todayShamsi(),
            time: currentTimeHHMM(),
            actorName: actor,
            actionType: 'updated',
            fieldLabel: 'مبلغ کل فاکتور',
            previousValue: formatRial(existing.amountRial),
            newValue: formatRial(amountRial),
            note: 'ویرایش مبلغ فاکتور',
          });
        }
        if (input.followUpStage && input.followUpStage !== existing.followUpStage) {
          newLogs.push({
            id: makeId('cl'),
            dateShamsi: todayShamsi(),
            time: currentTimeHHMM(),
            actorName: actor,
            actionType: 'stage_changed',
            fieldLabel: 'مرحله پیگیری',
            previousValue: INVOICE_STAGE_LABEL_MAP[existing.followUpStage],
            newValue: INVOICE_STAGE_LABEL_MAP[input.followUpStage],
            note: 'تغییر مرحله پیگیری فاکتور',
          });
        }
      }

      const full: Invoice = {
        id,
        invoiceNumber:
          input.invoiceNumber || existing?.invoiceNumber || `INV-${String(invoices.length + 101)}`,
        invoiceDescription: input.invoiceDescription ?? existing?.invoiceDescription ?? '',
        issueDate: input.issueDate ?? existing?.issueDate ?? todayGregorian(),
        actionDate,
        paymentDate: input.paymentDate ?? calc.latestPaymentDate ?? existing?.paymentDate ?? '',
        amountRial,
        letterNumber: input.letterNumber ?? existing?.letterNumber ?? '',
        followUpNotes: input.followUpNotes ?? existing?.followUpNotes ?? '',
        institutionId: input.institutionId ?? existing?.institutionId ?? 'inst_1',
        projectId: input.projectId ?? existing?.projectId ?? 'prj_1',
        contractId: input.contractId ?? existing?.contractId ?? '',
        totalPrepayment: calc.totalPrepayment,
        remainingBalance: calc.remainingBalance,
        paymentStatus: calc.paymentStatus,
        reminderDate: input.reminderDate ?? existing?.reminderDate ?? '',
        followUpStage: input.followUpStage ?? existing?.followUpStage ?? 'issued',
        followUps: input.followUps ?? existing?.followUps ?? [],
        changeLogs: [...newLogs, ...(input.changeLogs ?? prevLogs)].slice(0, 120),
        orgId: ORG_ID,
      };

      await persistInvoiceRecord(full, isNew);
      showToast(isNew ? `فاکتور ${full.invoiceNumber} ثبت شد.` : `فاکتور ${full.invoiceNumber} به‌روزرسانی شد.`);
    },
    [invoices, invoicePayments, profile, persistInvoiceRecord, showToast]
  );

  const addInvoiceFollowUp = useCallback(
    async (
      invoiceId: string,
      input: {
        stage: InvoiceFollowUpStage;
        channel: string;
        contactPerson: string;
        summary: string;
        nextAction: string;
        nextFollowUpDate: string;
        dateGregorian?: string;
      }
    ) => {
      const target = invoices.find((i) => i.id === invoiceId);
      if (!target) return;
      const gDate = input.dateGregorian || todayGregorian();
      const actor = profile?.displayName || 'کاربر سیستم';

      const newFollowUp: InvoiceFollowUp = {
        id: makeId('fu'),
        dateGregorian: gDate,
        dateShamsi: gregorianToShamsi(gDate),
        stage: input.stage,
        channel: input.channel.trim() || 'تماس تلفنی',
        contactPerson: input.contactPerson.trim() || '—',
        summary: input.summary.trim(),
        nextAction: input.nextAction.trim(),
        nextFollowUpDate: input.nextFollowUpDate || '',
        recordedByName: actor,
        recordedByEmployeeId: profile?.employeeId || '',
      };

      const addedLogs: InvoiceChangeLog[] = [
        {
          id: makeId('cl'),
          dateShamsi: todayShamsi(),
          time: currentTimeHHMM(),
          actorName: actor,
          actionType: 'followup_added',
          fieldLabel: 'ثبت پیگیری جدید',
          previousValue: INVOICE_STAGE_LABEL_MAP[target.followUpStage],
          newValue: INVOICE_STAGE_LABEL_MAP[input.stage],
          note: `${newFollowUp.channel} (${newFollowUp.contactPerson}): ${newFollowUp.summary.slice(0, 140)}`,
        },
      ];

      if (input.stage !== target.followUpStage) {
        addedLogs.unshift({
          id: makeId('cl'),
          dateShamsi: todayShamsi(),
          time: currentTimeHHMM(),
          actorName: actor,
          actionType: 'stage_changed',
          fieldLabel: 'تغییر مرحله پیگیری',
          previousValue: INVOICE_STAGE_LABEL_MAP[target.followUpStage],
          newValue: INVOICE_STAGE_LABEL_MAP[input.stage],
          note: input.nextAction.trim() || 'به‌روزرسانی مرحله پیگیری همراه با ثبت اقدام',
        });
      }

      const updated: Invoice = {
        ...target,
        followUpStage: input.stage,
        followUpNotes: input.summary.trim().slice(0, 950),
        reminderDate: input.nextFollowUpDate || target.reminderDate,
        followUps: [newFollowUp, ...target.followUps].slice(0, 80),
        changeLogs: [...addedLogs, ...target.changeLogs].slice(0, 120),
      };

      await persistInvoiceRecord(updated, false);
      showToast('پیگیری جدید و روند تغییرات فاکتور با موفقیت ثبت شد.');
    },
    [invoices, profile, persistInvoiceRecord, showToast]
  );

  const updateInvoiceFollowUpStage = useCallback(
    async (invoiceId: string, stage: InvoiceFollowUpStage, note?: string) => {
      const target = invoices.find((i) => i.id === invoiceId);
      if (!target || target.followUpStage === stage) return;
      const actor = profile?.displayName || 'کاربر سیستم';
      const logEntry: InvoiceChangeLog = {
        id: makeId('cl'),
        dateShamsi: todayShamsi(),
        time: currentTimeHHMM(),
        actorName: actor,
        actionType: 'stage_changed',
        fieldLabel: 'مرحله پیگیری فاکتور',
        previousValue: INVOICE_STAGE_LABEL_MAP[target.followUpStage],
        newValue: INVOICE_STAGE_LABEL_MAP[stage],
        note: note?.trim() || 'تغییر مستقیم مرحله پیگیری فاکتور',
      };
      const updated: Invoice = {
        ...target,
        followUpStage: stage,
        changeLogs: [logEntry, ...target.changeLogs].slice(0, 120),
      };
      await persistInvoiceRecord(updated, false);
      showToast(`مرحله پیگیری به «${INVOICE_STAGE_LABEL_MAP[stage]}» تغییر یافت.`);
    },
    [invoices, profile, persistInvoiceRecord, showToast]
  );

  const deleteInvoice = useCallback(
    async (id: string) => {
      if (authMode === 'local') {
        await callServerMutate('deleteInvoice', { id });
        setInvoices((prev) => prev.filter((i) => i.id !== id));
        showToast('فاکتور حذف شد.');
        return;
      }
      try {
        await deleteDoc(doc(db, 'tbl_Invoices', id));
        setInvoices((prev) => prev.filter((i) => i.id !== id));
        showToast('فاکتور حذف شد.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tbl_Invoices/${id}`);
      }
    },
    [authMode, callServerMutate, showToast]
  );

  const addInvoicePayment = useCallback(
    async (paymentInput: Omit<InvoicePayment, 'id' | 'orgId'>) => {
      const id = makeId('pay');
      const fullPay: InvoicePayment = { ...paymentInput, id, orgId: ORG_ID };
      const parentInv = invoices.find((i) => i.id === paymentInput.invoiceId);
      if (!parentInv) return;

      const nextPays = [fullPay, ...invoicePayments.filter((p) => p.invoiceId === parentInv.id)];
      const calc = computeInvoiceState(parentInv.amountRial, nextPays, parentInv.actionDate);
      const nextStage: InvoiceFollowUpStage =
        calc.paymentStatus === 'paid'
          ? 'settled'
          : calc.paymentStatus === 'partial'
            ? 'partial_paid'
            : parentInv.followUpStage;

      const logEntry: InvoiceChangeLog = {
        id: makeId('cl'),
        dateShamsi: todayShamsi(),
        time: currentTimeHHMM(),
        actorName: profile?.displayName || 'کاربر سیستم',
        actionType: 'payment_added',
        fieldLabel: `ثبت ${paymentInput.paymentType}`,
        previousValue: `مانده ${formatRial(parentInv.remainingBalance)}`,
        newValue: `مانده ${formatRial(calc.remainingBalance)}`,
        note: `واریز ${formatRial(paymentInput.paymentAmountRial)} · شماره پیگیری ${paymentInput.referenceNumber}`,
      };

      const updatedInv: Invoice = {
        ...parentInv,
        totalPrepayment: calc.totalPrepayment,
        remainingBalance: calc.remainingBalance,
        paymentStatus: calc.paymentStatus,
        paymentDate: calc.latestPaymentDate || parentInv.paymentDate,
        followUpStage: nextStage,
        changeLogs: [logEntry, ...parentInv.changeLogs].slice(0, 120),
      };

      if (authMode === 'local') {
        await callServerMutate('addInvoicePayment', { payment: fullPay, invoice: updatedInv });
        setInvoicePayments((prev) => [fullPay, ...prev]);
        setInvoices((prev) => prev.map((i) => (i.id === parentInv.id ? updatedInv : i)));
        showToast('پرداخت ثبت و مانده فاکتور به‌صورت خودکار محاسبه شد.');
        return;
      }

      const { id: _pid, ...payPayload } = fullPay;
      const { id: _iid, ...invPayload } = updatedInv;
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'tbl_InvoicePayments', id), payPayload);
        batch.set(doc(db, 'tbl_Invoices', parentInv.id), invPayload);
        await batch.commit();

        setInvoicePayments((prev) => [fullPay, ...prev]);
        setInvoices((prev) => prev.map((i) => (i.id === parentInv.id ? updatedInv : i)));
        showToast('پرداخت ثبت و مانده فاکتور به‌صورت خودکار محاسبه شد.');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `tbl_InvoicePayments/${id}`);
      }
    },
    [authMode, invoices, invoicePayments, profile, callServerMutate, showToast]
  );

  const deleteInvoicePayment = useCallback(
    async (paymentId: string, invoiceId: string) => {
      const parentInv = invoices.find((i) => i.id === invoiceId);
      const targetPay = invoicePayments.find((p) => p.id === paymentId);
      if (!parentInv) return;
      const nextPays = invoicePayments.filter((p) => p.invoiceId === invoiceId && p.id !== paymentId);
      const calc = computeInvoiceState(parentInv.amountRial, nextPays, parentInv.actionDate);
      const logEntry: InvoiceChangeLog = {
        id: makeId('cl'),
        dateShamsi: todayShamsi(),
        time: currentTimeHHMM(),
        actorName: profile?.displayName || 'کاربر سیستم',
        actionType: 'payment_deleted',
        fieldLabel: 'حذف رکورد پرداخت',
        previousValue: `مانده ${formatRial(parentInv.remainingBalance)}`,
        newValue: `مانده ${formatRial(calc.remainingBalance)}`,
        note: targetPay ? `حذف واریز ${formatRial(targetPay.paymentAmountRial)}` : 'حذف پرداخت ثبت‌شده',
      };
      const updatedInv: Invoice = {
        ...parentInv,
        totalPrepayment: calc.totalPrepayment,
        remainingBalance: calc.remainingBalance,
        paymentStatus: calc.paymentStatus,
        paymentDate: calc.latestPaymentDate,
        changeLogs: [logEntry, ...parentInv.changeLogs].slice(0, 120),
      };

      if (authMode === 'local') {
        await callServerMutate('deleteInvoicePayment', { paymentId, invoice: updatedInv });
        setInvoicePayments((prev) => prev.filter((p) => p.id !== paymentId));
        setInvoices((prev) => prev.map((i) => (i.id === invoiceId ? updatedInv : i)));
        showToast('رکورد پرداخت حذف و مانده فاکتور اصلاح شد.');
        return;
      }

      const { id: _iid, ...invPayload } = updatedInv;
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'tbl_InvoicePayments', paymentId));
        batch.set(doc(db, 'tbl_Invoices', invoiceId), invPayload);
        await batch.commit();
        setInvoicePayments((prev) => prev.filter((p) => p.id !== paymentId));
        setInvoices((prev) => prev.map((i) => (i.id === invoiceId ? updatedInv : i)));
        showToast('رکورد پرداخت حذف و مانده فاکتور اصلاح شد.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tbl_InvoicePayments/${paymentId}`);
      }
    },
    [authMode, invoices, invoicePayments, profile, callServerMutate, showToast]
  );

  const saveLookupItem = useCallback(
    async (input: Partial<LookupItem> & { id?: string; tableKey: LookupTableKey }) => {
      const isNew = !input.id;
      const id = input.id || makeId('lkp');
      const existing = lookups.find((l) => l.id === id);
      const sameTable = lookups.filter((l) => l.tableKey === input.tableKey);
      const full: LookupItem = {
        id,
        tableKey: input.tableKey,
        title: input.title ?? existing?.title ?? '',
        code: input.code ?? existing?.code ?? `CODE-${sameTable.length + 1}`,
        sortOrder: Number(input.sortOrder ?? existing?.sortOrder ?? sameTable.length + 1),
        mainGroupId: input.mainGroupId ?? existing?.mainGroupId ?? '',
        isClosed: Boolean(input.isClosed ?? existing?.isClosed ?? false),
        color: input.color ?? existing?.color ?? '#0D9488',
        isActive: input.isActive ?? existing?.isActive ?? true,
        orgId: ORG_ID,
      };
      if (authMode === 'local') {
        await callServerMutate('saveLookupItem', { item: full });
        setLookups((prev) =>
          (isNew ? [...prev, full] : prev.map((l) => (l.id === id ? full : l))).sort(
            (a, b) => a.sortOrder - b.sortOrder
          )
        );
        showToast(isNew ? 'آیتم جدید در اطلاعات پایه ثبت شد.' : 'آیتم اطلاعات پایه ویرایش شد.');
        return;
      }
      const { id: _id, ...payload } = full;
      try {
        await setDoc(doc(db, 'lkp_Items', id), payload);
        setLookups((prev) =>
          (isNew ? [...prev, full] : prev.map((l) => (l.id === id ? full : l))).sort(
            (a, b) => a.sortOrder - b.sortOrder
          )
        );
        showToast(isNew ? 'آیتم جدید در اطلاعات پایه ثبت شد.' : 'آیتم اطلاعات پایه ویرایش شد.');
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `lkp_Items/${id}`);
      }
    },
    [authMode, lookups, callServerMutate, showToast]
  );

  const deleteLookupItem = useCallback(
    async (id: string) => {
      if (authMode === 'local') {
        await callServerMutate('deleteLookupItem', { id });
        setLookups((prev) => prev.filter((l) => l.id !== id));
        showToast('آیتم از اطلاعات پایه حذف شد.');
        return;
      }
      try {
        await deleteDoc(doc(db, 'lkp_Items', id));
        setLookups((prev) => prev.filter((l) => l.id !== id));
        showToast('آیتم از اطلاعات پایه حذف شد.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `lkp_Items/${id}`);
      }
    },
    [authMode, callServerMutate, showToast]
  );

  const saveDailyReport = useCallback(
    async (input: Partial<DailyReport> & { id?: string }) => {
      if (!profile) return;
      const isNew = !input.id;
      const id = input.id || makeId('dr');
      const existing = dailyReports.find((r) => r.id === id);
      const gDate = input.gregorianDate || existing?.gregorianDate || todayGregorian();
      const startTime = input.startTime ?? existing?.startTime ?? '08:30';
      const endTime = input.endTime ?? existing?.endTime ?? '16:30';
      const dur = computeDuration(startTime, endTime);

      const full: DailyReport = {
        id,
        employeeId: input.employeeId ?? existing?.employeeId ?? (profile.employeeId || employees[0]?.id || 'emp_1'),
        authorUid: existing?.authorUid || profile.uid,
        internalUnitId: input.internalUnitId ?? existing?.internalUnitId ?? (profile.internalUnitId || 'unit_1'),
        gregorianDate: gDate,
        shamsiDate: gregorianToShamsi(gDate),
        startTime,
        endTime,
        durationHours: dur.durationHours,
        activityId: input.activityId ?? existing?.activityId ?? '',
        projectId: input.projectId ?? existing?.projectId ?? '',
        summary: input.summary ?? existing?.summary ?? '',
        challenges: input.challenges ?? existing?.challenges ?? '',
        nextDayPlan: input.nextDayPlan ?? existing?.nextDayPlan ?? '',
        status: input.status ?? existing?.status ?? 'submitted',
        orgId: ORG_ID,
      };
      if (authMode === 'local') {
        await callServerMutate('saveDailyReport', { item: full });
        setDailyReports((prev) => (isNew ? [full, ...prev] : prev.map((r) => (r.id === id ? full : r))));
        showToast(isNew ? 'گزارش فعالیت روزانه ثبت شد.' : 'گزارش روزانه به‌روزرسانی شد.');
        return;
      }
      const { id: _id, ...payload } = full;
      try {
        await setDoc(doc(db, 'tbl_DailyReports', id), payload);
        setDailyReports((prev) => (isNew ? [full, ...prev] : prev.map((r) => (r.id === id ? full : r))));
        showToast(isNew ? 'گزارش فعالیت روزانه ثبت شد.' : 'گزارش روزانه به‌روزرسانی شد.');
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `tbl_DailyReports/${id}`);
      }
    },
    [authMode, dailyReports, profile, employees, callServerMutate, showToast]
  );

  const deleteDailyReport = useCallback(
    async (id: string) => {
      if (authMode === 'local') {
        await callServerMutate('deleteDailyReport', { id });
        setDailyReports((prev) => prev.filter((r) => r.id !== id));
        showToast('گزارش روزانه حذف شد.');
        return;
      }
      try {
        await deleteDoc(doc(db, 'tbl_DailyReports', id));
        setDailyReports((prev) => prev.filter((r) => r.id !== id));
        showToast('گزارش روزانه حذف شد.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tbl_DailyReports/${id}`);
      }
    },
    [authMode, callServerMutate, showToast]
  );

  const saveDocument = useCallback(
    async (input: Partial<DocumentRecord> & { id?: string }) => {
      if (!profile) return;
      const isNew = !input.id;
      const id = input.id || makeId('doc');
      const existing = documents.find((d) => d.id === id);

      const defaultSteps = [
        { stage: 1, stageTitle: 'بررسی کارشناسی و کنترل قالب', approverRole: 'employee' as UserRole, approverName: 'مسئول کنترل مستندات', status: 'pending' as const, comment: '', actedAtShamsi: '' },
        { stage: 2, stageTitle: 'تایید فنی مدیر واحد', approverRole: 'unit_manager' as UserRole, approverName: 'مدیر واحد مرتبط', status: 'pending' as const, comment: '', actedAtShamsi: '' },
        { stage: 3, stageTitle: 'تصویب نهایی مدیریت ارشد', approverRole: 'admin' as UserRole, approverName: 'مدیر سیستم', status: 'pending' as const, comment: '', actedAtShamsi: '' },
      ];

      const full: DocumentRecord = {
        id,
        docCode: input.docCode || existing?.docCode || `DOC-1405-${String(documents.length + 1).padStart(2, '0')}`,
        title: input.title ?? existing?.title ?? '',
        category: input.category ?? existing?.category ?? 'مستند فنی',
        version: input.version ?? existing?.version ?? '1.0',
        fileName: input.fileName ?? existing?.fileName ?? 'document.pdf',
        fileSizeKb: Number(input.fileSizeKb ?? existing?.fileSizeKb ?? 350),
        projectId: input.projectId ?? existing?.projectId ?? (projects[0]?.id || ''),
        internalUnitId: input.internalUnitId ?? existing?.internalUnitId ?? (profile.internalUnitId || 'unit_1'),
        uploadedByEmployeeId: existing?.uploadedByEmployeeId || profile.employeeId || 'emp_1',
        uploadedByUid: existing?.uploadedByUid || profile.uid,
        uploadedDate: existing?.uploadedDate || todayGregorian(),
        currentStage: input.currentStage ?? existing?.currentStage ?? 1,
        overallStatus: input.overallStatus ?? existing?.overallStatus ?? 'in_review',
        approvalSteps: input.approvalSteps ?? existing?.approvalSteps ?? defaultSteps,
        description: input.description ?? existing?.description ?? '',
        orgId: ORG_ID,
      };
      if (authMode === 'local') {
        await callServerMutate('saveDocument', { item: full });
        setDocuments((prev) => (isNew ? [full, ...prev] : prev.map((d) => (d.id === id ? full : d))));
        showToast(isNew ? 'سند در چرخه تاییدیه چندمرحله‌ای ثبت شد.' : 'سند به‌روزرسانی شد.');
        return;
      }
      const { id: _id, ...payload } = full;
      try {
        await setDoc(doc(db, 'tbl_Documents', id), payload);
        setDocuments((prev) => (isNew ? [full, ...prev] : prev.map((d) => (d.id === id ? full : d))));
        showToast(isNew ? 'سند در چرخه تاییدیه چندمرحله‌ای ثبت شد.' : 'سند به‌روزرسانی شد.');
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `tbl_Documents/${id}`);
      }
    },
    [authMode, documents, projects, profile, callServerMutate, showToast]
  );

  const actOnDocumentApproval = useCallback(
    async (docId: string, decision: 'approved' | 'rejected', comment: string) => {
      const target = documents.find((d) => d.id === docId);
      if (!target || !profile) return;

      const updatedSteps = target.approvalSteps.map((step) =>
        step.stage === target.currentStage
          ? {
              ...step,
              status: decision,
              comment: comment || (decision === 'approved' ? 'تایید شد.' : 'نیاز به اصلاح دارد.'),
              approverName: profile.displayName,
              actedAtShamsi: todayShamsi(),
            }
          : step
      );

      let nextStage = target.currentStage;
      let nextStatus: DocumentRecord['overallStatus'] = target.overallStatus;
      if (decision === 'rejected') {
        nextStatus = 'rejected';
      } else if (target.currentStage >= target.approvalSteps.length) {
        nextStatus = 'approved';
      } else {
        nextStage = target.currentStage + 1;
        nextStatus = 'in_review';
      }

      await saveDocument({
        ...target,
        currentStage: nextStage,
        overallStatus: nextStatus,
        approvalSteps: updatedSteps,
      });
    },
    [documents, profile, saveDocument]
  );

  const saveMeeting = useCallback(
    async (input: Partial<MeetingRecord> & { id?: string }) => {
      const isNew = !input.id;
      const id = input.id || makeId('mtg');
      const existing = meetings.find((m) => m.id === id);
      const gDate = input.gregorianDate || existing?.gregorianDate || todayGregorian();
      const full: MeetingRecord = {
        id,
        meetingCode: input.meetingCode || existing?.meetingCode || `MTG-1405-${String(meetings.length + 1).padStart(2, '0')}`,
        title: input.title ?? existing?.title ?? '',
        gregorianDate: gDate,
        shamsiDate: gregorianToShamsi(gDate),
        startTime: input.startTime ?? existing?.startTime ?? '10:00',
        endTime: input.endTime ?? existing?.endTime ?? '11:30',
        location: input.location ?? existing?.location ?? 'سالن جلسات مرکزی',
        projectId: input.projectId ?? existing?.projectId ?? (projects[0]?.id || ''),
        internalUnitId: input.internalUnitId ?? existing?.internalUnitId ?? 'unit_2',
        organizerEmployeeId: input.organizerEmployeeId ?? existing?.organizerEmployeeId ?? (profile?.employeeId || 'emp_1'),
        attendeeIds: input.attendeeIds ?? existing?.attendeeIds ?? ['emp_1', 'emp_2'],
        status: input.status ?? existing?.status ?? 'scheduled',
        minutesSummary: input.minutesSummary ?? existing?.minutesSummary ?? '',
        actionItems: input.actionItems ?? existing?.actionItems ?? [],
        orgId: ORG_ID,
      };
      if (authMode === 'local') {
        await callServerMutate('saveMeeting', { item: full });
        setMeetings((prev) => (isNew ? [full, ...prev] : prev.map((m) => (m.id === id ? full : m))));
        showToast(isNew ? 'جلسه جدید ثبت شد.' : 'اطلاعات جلسه و صورتجلسه ذخیره شد.');
        return;
      }
      const { id: _id, ...payload } = full;
      try {
        await setDoc(doc(db, 'tbl_Meetings', id), payload);
        setMeetings((prev) => (isNew ? [full, ...prev] : prev.map((m) => (m.id === id ? full : m))));
        showToast(isNew ? 'جلسه جدید ثبت شد.' : 'اطلاعات جلسه و صورتجلسه ذخیره شد.');
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `tbl_Meetings/${id}`);
      }
    },
    [authMode, meetings, projects, profile, callServerMutate, showToast]
  );

  const convertMeetingItemToTask = useCallback(
    async (meetingId: string, itemId: string) => {
      const mtg = meetings.find((m) => m.id === meetingId);
      if (!mtg || !profile) return;
      const actionItem = mtg.actionItems.find((i) => i.id === itemId);
      if (!actionItem || actionItem.isConverted) return;

      const createdTask = await saveActivity({
        workDescription: `[مصوبه ${mtg.meetingCode}] ${actionItem.title}`,
        employeeId: actionItem.assigneeEmployeeId || 'emp_1',
        projectId: mtg.projectId || projects[0]?.id || 'prj_1',
        internalUnitId: mtg.internalUnitId || 'unit_1',
        actionDueDate: actionItem.dueDate || todayGregorian(),
        resultDueDate: actionItem.dueDate || todayGregorian(),
        notes: `ایجادشده مستقیم از صورتجلسه: ${mtg.title}`,
        commMethodId: 'comm_2',
        executionStatusId: 'st_open',
      });

      const updatedItems = mtg.actionItems.map((it) =>
        it.id === itemId
          ? {
              ...it,
              isConverted: true,
              convertedActivityId: createdTask.id,
              convertedActivityCode: createdTask.activityCode,
            }
          : it
      );
      await saveMeeting({ ...mtg, actionItems: updatedItems });
      await pushNotification({
        recipientUid: profile.uid,
        title: `تبدیل مصوبه به وظیفه ${createdTask.activityCode}`,
        message: `مصوبه «${actionItem.title}» از جلسه ${mtg.meetingCode} به کارمند ارجاع داده شد.`,
        category: 'meeting',
        targetTab: 'tasks',
      });
    },
    [meetings, profile, projects, saveActivity, saveMeeting, pushNotification]
  );

  const saveEvent = useCallback(
    async (input: Partial<EventRecord> & { id?: string }) => {
      const isNew = !input.id;
      const id = input.id || makeId('evt');
      const existing = events.find((e) => e.id === id);
      const eventDate = input.eventDate || existing?.eventDate || todayGregorian();
      const resources = input.resources ?? existing?.resources ?? [];
      const computedSpent =
        resources.length > 0
          ? resources.reduce((sum, r) => sum + Number(r.actualCostRial || 0), 0)
          : Number(input.spentRial ?? existing?.spentRial ?? 0);

      const full: EventRecord = {
        id,
        eventCode: input.eventCode || existing?.eventCode || `EVT-1405-${String(events.length + 1).padStart(2, '0')}`,
        title: input.title ?? existing?.title ?? '',
        eventDate,
        shamsiDate: gregorianToShamsi(eventDate),
        venue: input.venue ?? existing?.venue ?? '',
        internalUnitId: input.internalUnitId ?? existing?.internalUnitId ?? 'unit_4',
        projectId: input.projectId ?? existing?.projectId ?? '',
        status: input.status ?? existing?.status ?? 'planning',
        budgetRial: Number(input.budgetRial ?? existing?.budgetRial ?? 0),
        spentRial: computedSpent,
        staffAssignments: input.staffAssignments ?? existing?.staffAssignments ?? [],
        resources,
        checklists: input.checklists ?? existing?.checklists ?? [],
        notes: input.notes ?? existing?.notes ?? '',
        orgId: ORG_ID,
      };
      if (authMode === 'local') {
        await callServerMutate('saveEvent', { item: full });
        setEvents((prev) => (isNew ? [full, ...prev] : prev.map((e) => (e.id === id ? full : e))));
        showToast(isNew ? 'همایش / رویداد جدید ثبت شد.' : 'تغییرات همایش ذخیره شد.');
        return;
      }
      const { id: _id, ...payload } = full;
      try {
        await setDoc(doc(db, 'tbl_Events', id), payload);
        setEvents((prev) => (isNew ? [full, ...prev] : prev.map((e) => (e.id === id ? full : e))));
        showToast(isNew ? 'همایش / رویداد جدید ثبت شد.' : 'تغییرات همایش ذخیره شد.');
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `tbl_Events/${id}`);
      }
    },
    [authMode, events, callServerMutate, showToast]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      if (authMode === 'local') {
        await callServerMutate('markNotificationRead', { id });
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
        return;
      }
      try {
        await updateDoc(doc(db, 'tbl_Notifications', id), { isRead: true });
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tbl_Notifications/${id}`);
      }
    },
    [authMode, callServerMutate]
  );

  const saveTelegramSettings = useCallback(
    async (patch: Partial<SystemSetting>) => {
      if (!hasPermission('manage_settings')) return;
      const nowIso = new Date().toISOString();
      const full: SystemSetting = {
        id: 'seed_v1',
        settingKey: 'seed_v1',
        seeded: systemSettings?.seeded ?? true,
        telegramEnabled: patch.telegramEnabled ?? systemSettings?.telegramEnabled ?? false,
        telegramChatId: patch.telegramChatId ?? systemSettings?.telegramChatId ?? '',
        telegramNotifyTasks: patch.telegramNotifyTasks ?? systemSettings?.telegramNotifyTasks ?? true,
        telegramNotifyPayments: patch.telegramNotifyPayments ?? systemSettings?.telegramNotifyPayments ?? true,
        telegramNotifyChecklists: patch.telegramNotifyChecklists ?? systemSettings?.telegramNotifyChecklists ?? true,
        lastTestResult: patch.lastTestResult ?? systemSettings?.lastTestResult ?? '',
        updatedAt: nowIso,
        orgId: ORG_ID,
      };
      if (authMode === 'local') {
        await callServerMutate('saveTelegramSettings', { item: full });
        setSystemSettings(full);
        showToast('تنظیمات اعلان‌ها و تلگرام ذخیره شد.');
        return;
      }
      const { id: _id, ...payload } = full;
      try {
        await setDoc(doc(db, 'tbl_SystemSettings', 'seed_v1'), payload);
        setSystemSettings(full);
        showToast('تنظیمات اعلان‌ها و تلگرام ذخیره شد.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'tbl_SystemSettings/seed_v1');
      }
    },
    [authMode, hasPermission, systemSettings, callServerMutate, showToast]
  );

  const value: WorkspaceContextValue = {
    authReady,
    isAuthenticated,
    authMode,
    user,
    profile,
    allProfiles,
    loadingData,
    dataError,
    toast,
    showToast,
    loginWithCredentials,
    claimInitialAdmin,
    signOutSession,
    getAuthHeader,
    lookups,
    employees,
    contracts,
    projects,
    activities: scopedActivities,
    invoices: scopedInvoices,
    invoicePayments: scopedPayments,
    importBatches,
    dailyReports: scopedDailyReports,
    documents,
    meetings,
    events,
    notifications,
    systemSettings,
    getLookupTitle,
    getLookupList,
    getEmployeeName,
    getProjectTitle,
    getContractTitle,
    isStatusClosed,
    effectiveRole,
    effectiveDelegationRank,
    effectivePermissions,
    hasPermission,
    canAccessTab,
    canDelegateToEmployee,
    getDelegatableEmployees,
    canManageAll,
    canManageUnit,
    canManageFinance,
    refreshAll,
    reseedWorkspace,
    updateDashboardWidgets,
    updateUserRole,
    saveActivity,
    deleteActivity,
    importActivitiesFromExcel,
    saveProject,
    deleteProject,
    saveContract,
    deleteContract,
    saveEmployee,
    deleteEmployee,
    saveInvoice,
    deleteInvoice,
    addInvoicePayment,
    deleteInvoicePayment,
    addInvoiceFollowUp,
    updateInvoiceFollowUpStage,
    saveLookupItem,
    deleteLookupItem,
    saveDailyReport,
    deleteDailyReport,
    saveDocument,
    actOnDocumentApproval,
    saveMeeting,
    convertMeetingItemToTask,
    saveEvent,
    markNotificationRead,
    pushNotification,
    saveTelegramSettings,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
