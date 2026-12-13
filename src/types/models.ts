export type UserRole = 'admin' | 'unit_manager' | 'finance' | 'employee';

export type PermissionKey =
  | 'view_dashboard'
  | 'view_analytics'
  | 'view_tasks'
  | 'manage_tasks'
  | 'delegate_tasks'
  | 'view_kanban_gantt'
  | 'view_daily_reports'
  | 'approve_daily_reports'
  | 'view_projects'
  | 'manage_projects'
  | 'manage_employees'
  | 'view_finance'
  | 'manage_finance'
  | 'view_documents'
  | 'approve_documents'
  | 'view_meetings'
  | 'manage_meetings'
  | 'view_events'
  | 'manage_events'
  | 'view_lookups'
  | 'manage_lookups'
  | 'view_settings'
  | 'manage_settings';

export const ALL_PERMISSIONS: PermissionKey[] = [
  'view_dashboard',
  'view_analytics',
  'view_tasks',
  'manage_tasks',
  'delegate_tasks',
  'view_kanban_gantt',
  'view_daily_reports',
  'approve_daily_reports',
  'view_projects',
  'manage_projects',
  'manage_employees',
  'view_finance',
  'manage_finance',
  'view_documents',
  'approve_documents',
  'view_meetings',
  'manage_meetings',
  'view_events',
  'manage_events',
  'view_lookups',
  'manage_lookups',
  'view_settings',
  'manage_settings',
];

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  view_dashboard: 'مشاهده داشبورد مدیریتی',
  view_analytics: 'گزارش‌های تحلیلی و آماری',
  view_tasks: 'مشاهده وظایف و زیر‌وظایف',
  manage_tasks: 'ثبت، ویرایش و مدیریت وظایف',
  delegate_tasks: 'ارجاع سطح‌به‌سطح وظایف',
  view_kanban_gantt: 'نمودار کارتی (کانبان) و گانت',
  view_daily_reports: 'ثبت گزارش فعالیت روزانه',
  approve_daily_reports: 'بررسی و تایید گزارش روزانه واحد',
  view_projects: 'مشاهده پروژه‌ها و قراردادها',
  manage_projects: 'ثبت و ویرایش پروژه‌ها و قراردادها',
  manage_employees: 'مدیریت کارکنان، کاربری و دسترسی‌ها',
  view_finance: 'مشاهده فاکتورها و گزارش مالی',
  manage_finance: 'ثبت فاکتور، پرداخت و پیگیری مالی',
  view_documents: 'مشاهده و بارگذاری مستندات',
  approve_documents: 'تایید مرحله‌ای مستندات',
  view_meetings: 'مشاهده جلسات و صورتجلسات',
  manage_meetings: 'ثبت جلسه و تبدیل مصوبه به وظیفه',
  view_events: 'مشاهده همایش‌ها و ایونت‌ها',
  manage_events: 'مدیریت منابع، بودجه و چک‌لیست همایش',
  view_lookups: 'مشاهده اطلاعات پایه',
  manage_lookups: 'ویرایش اطلاعات پایه',
  view_settings: 'مشاهده تنظیمات سامانه',
  manage_settings: 'پیکربندی تلگرام، نقش‌ها و سامانه',
};

export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, PermissionKey[]> = {
  admin: [...ALL_PERMISSIONS],
  unit_manager: [
    'view_dashboard',
    'view_analytics',
    'view_tasks',
    'manage_tasks',
    'delegate_tasks',
    'view_kanban_gantt',
    'view_daily_reports',
    'approve_daily_reports',
    'view_projects',
    'manage_projects',
    'view_documents',
    'approve_documents',
    'view_meetings',
    'manage_meetings',
    'view_events',
    'manage_events',
    'view_lookups',
  ],
  finance: [
    'view_dashboard',
    'view_analytics',
    'view_tasks',
    'manage_tasks',
    'delegate_tasks',
    'view_kanban_gantt',
    'view_daily_reports',
    'view_projects',
    'view_finance',
    'manage_finance',
    'view_documents',
    'view_meetings',
    'view_events',
  ],
  employee: [
    'view_dashboard',
    'view_tasks',
    'view_kanban_gantt',
    'view_daily_reports',
    'view_documents',
    'view_meetings',
    'view_events',
  ],
};

export const ROLE_DELEGATION_RANK: Record<UserRole, number> = {
  admin: 1,
  unit_manager: 2,
  finance: 3,
  employee: 4,
};

export const DELEGATION_RANK_LABELS: Record<number, string> = {
  1: 'سطح ۱ — مدیریت ارشد (ارجاع به تمام سطوح)',
  2: 'سطح ۲ — مدیر واحد (ارجاع به واحد و سطوح پایین‌تر)',
  3: 'سطح ۳ — سرپرست / مالی (ارجاع به کارشناسان)',
  4: 'سطح ۴ — کارشناس / کارمند (اجرا و گزارش‌دهی)',
};

export type LookupTableKey =
  | 'lkp_Institutions'
  | 'lkp_Priorities'
  | 'lkp_MainGroups'
  | 'lkp_Categories'
  | 'lkp_ProgramTitles'
  | 'lkp_ActivityTypes'
  | 'lkp_Platforms'
  | 'lkp_Stakeholders'
  | 'lkp_InternalUnits'
  | 'lkp_CommMethods'
  | 'lkp_ExecutionStatuses';

export const LOOKUP_TABLE_META: Record<
  LookupTableKey,
  { labelFa: string; description: string; hasSortOrder?: boolean; hasMainGroup?: boolean; hasIsClosed?: boolean }
> = {
  lkp_Institutions: { labelFa: 'موسسات و سازمان‌ها', description: 'فهرست موسسات کارفرما و همکار' },
  lkp_Priorities: { labelFa: 'اولویت‌ها', description: 'سطوح اولویت با ترتیب عددی', hasSortOrder: true },
  lkp_MainGroups: { labelFa: 'گروه‌های اصلی', description: 'دسته‌بندی کلان فعالیت‌ها' },
  lkp_Categories: { labelFa: 'دسته‌بندی‌ها', description: 'زیرمجموعه گروه‌های اصلی', hasMainGroup: true },
  lkp_ProgramTitles: { labelFa: 'عناوین برنامه', description: 'برنامه‌های راهبردی و اجرایی' },
  lkp_ActivityTypes: { labelFa: 'انواع فعالیت', description: 'ماهیت اجرایی هر فعالیت' },
  lkp_Platforms: { labelFa: 'پلتفرم‌های انتشار', description: 'بسترهای انتشار و تحویل' },
  lkp_Stakeholders: { labelFa: 'طرف‌های تعامل', description: 'ذی‌نفعان درون و برون‌سازمانی' },
  lkp_InternalUnits: { labelFa: 'واحدهای داخلی', description: 'ساختار واحدهای سازمانی شرکت' },
  lkp_CommMethods: { labelFa: 'نحوه ارتباط', description: 'کانال‌های ارتباطی رسمی' },
  lkp_ExecutionStatuses: {
    labelFa: 'وضعیت‌های اجرا',
    description: 'مراحل چرخه کار و شرط توقف شمارش روزهای معطل‌مانده',
    hasIsClosed: true,
    hasSortOrder: true,
  },
};

export interface LookupItem {
  id: string;
  tableKey: LookupTableKey;
  title: string;
  code: string;
  sortOrder: number;
  mainGroupId: string;
  isClosed: boolean;
  color: string;
  isActive: boolean;
  orgId: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  username?: string;
  displayName: string;
  role: UserRole;
  delegationRank?: number;
  permissions?: PermissionKey[];
  employeeId: string;
  internalUnitId: string;
  orgId: string;
  isActive: boolean;
  telegramChatId: string;
  dashboardWidgets: string[];
  createdAt: string;
  updatedAt: string;
  authMode?: 'google' | 'local';
}

export interface Employee {
  id: string;
  personnelCode: string;
  fullName: string;
  jobTitle: string;
  internalUnitId: string;
  role: UserRole;
  delegationRank: number;
  username: string;
  hasAccount: boolean;
  permissions: PermissionKey[];
  isActive: boolean;
  linkedUid: string;
  orgId: string;
}

export interface Contract {
  id: string;
  contractCode: string;
  title: string;
  institutionId: string;
  startDate: string;
  endDate: string;
  totalAmountRial: number;
  orgId: string;
}

export interface Project {
  id: string;
  projectCode: string;
  title: string;
  projectType: 'contractual' | 'internal';
  contractId: string;
  institutionId: string;
  managerEmployeeId: string;
  orgId: string;
}

export interface ActivityAttachment {
  id: string;
  fileName: string;
  fileType: string;
  sizeKb: number;
  uploadedAtShamsi: string;
  uploadedByName: string;
}

export interface ActivityDelegation {
  id: string;
  fromEmployeeId: string;
  toEmployeeId: string;
  level: number;
  note: string;
  dateShamsi: string;
}

export interface ActivityProgressReport {
  id: string;
  authorEmployeeId: string;
  dateShamsi: string;
  progressPercent: number;
  summary: string;
}

export interface Activity {
  id: string;
  activityCode: string;
  parentActivityId: string;
  gregorianDate: string;
  shamsiDate: string;
  actionDueDate: string;
  resultDueDate: string;
  completedDate: string;
  startTime: string;
  endTime: string;
  durationFormatted: string;
  durationHours: number;
  pendingDays: number;
  workDescription: string;
  notes: string;
  sourceRecordUuid: string;
  importBatchId: string;
  employeeId: string;
  delegatorEmployeeId: string;
  delegationLevel: number;
  contractId: string;
  projectId: string;
  institutionId: string;
  priorityId: string;
  mainGroupId: string;
  categoryId: string;
  programTitleId: string;
  activityTypeId: string;
  platformId: string;
  stakeholderId: string;
  internalUnitId: string;
  commMethodId: string;
  executionStatusId: string;
  progressPercent: number;
  attachments: ActivityAttachment[];
  delegationHistory: ActivityDelegation[];
  progressReports: ActivityProgressReport[];
  createdByUid: string;
  orgId: string;
}

export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'overdue';

export type InvoiceFollowUpStage =
  | 'issued'
  | 'letter_sent'
  | 'under_review'
  | 'approved_for_payment'
  | 'partial_paid'
  | 'settled'
  | 'disputed';

export const INVOICE_FOLLOWUP_STAGES: Array<{
  key: InvoiceFollowUpStage;
  label: string;
  stepOrder: number;
  colorClass: string;
}> = [
  { key: 'issued', label: 'صدور و ثبت اولیه', stepOrder: 1, colorClass: 'text-slate-700 bg-slate-100' },
  { key: 'letter_sent', label: 'ارسال نامه و مدارک به کارفرما', stepOrder: 2, colorClass: 'text-blue-800 bg-blue-50' },
  { key: 'under_review', label: 'در دست بررسی مالی / ذی‌حسابی', stepOrder: 3, colorClass: 'text-amber-800 bg-amber-50' },
  { key: 'approved_for_payment', label: 'تاییدشده در صف پرداخت', stepOrder: 4, colorClass: 'text-teal-800 bg-teal-50' },
  { key: 'partial_paid', label: 'پرداخت مرحله‌ای / پیگیری مانده', stepOrder: 5, colorClass: 'text-indigo-800 bg-indigo-50' },
  { key: 'settled', label: 'تسویه نهایی و بایگانی', stepOrder: 6, colorClass: 'text-emerald-800 bg-emerald-50' },
  { key: 'disputed', label: 'نیازمند اصلاح / پیگیری ویژه', stepOrder: 3, colorClass: 'text-red-800 bg-red-50' },
];

export const INVOICE_STAGE_LABEL_MAP: Record<InvoiceFollowUpStage, string> = {
  issued: 'صدور و ثبت اولیه',
  letter_sent: 'ارسال نامه و مدارک به کارفرما',
  under_review: 'در دست بررسی مالی / ذی‌حسابی',
  approved_for_payment: 'تاییدشده در صف پرداخت',
  partial_paid: 'پرداخت مرحله‌ای / پیگیری مانده',
  settled: 'تسویه نهایی و بایگانی',
  disputed: 'نیازمند اصلاح / پیگیری ویژه',
};

export interface InvoiceFollowUp {
  id: string;
  dateGregorian: string;
  dateShamsi: string;
  stage: InvoiceFollowUpStage;
  channel: string;
  contactPerson: string;
  summary: string;
  nextAction: string;
  nextFollowUpDate: string;
  recordedByName: string;
  recordedByEmployeeId: string;
}

export interface InvoiceChangeLog {
  id: string;
  dateShamsi: string;
  time: string;
  actorName: string;
  actionType: 'created' | 'updated' | 'stage_changed' | 'followup_added' | 'payment_added' | 'payment_deleted';
  fieldLabel: string;
  previousValue: string;
  newValue: string;
  note: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  invoiceDescription: string;
  issueDate: string;
  actionDate: string;
  paymentDate: string;
  amountRial: number;
  letterNumber: string;
  followUpNotes: string;
  institutionId: string;
  projectId: string;
  contractId: string;
  totalPrepayment: number;
  remainingBalance: number;
  paymentStatus: PaymentStatus;
  reminderDate: string;
  followUpStage: InvoiceFollowUpStage;
  followUps: InvoiceFollowUp[];
  changeLogs: InvoiceChangeLog[];
  orgId: string;
}

export interface InvoicePayment {
  id: string;
  invoiceId: string;
  paymentDate: string;
  paymentAmountRial: number;
  paymentType: string;
  referenceNumber: string;
  notes: string;
  orgId: string;
}

export interface ImportBatch {
  id: string;
  fileName: string;
  uploaderPersonnelCode: string;
  uploaderName: string;
  importedAt: string;
  newRecordsCount: number;
  duplicateRecordsCount: number;
  notes: string;
  orgId: string;
}

export interface DailyReport {
  id: string;
  employeeId: string;
  authorUid: string;
  internalUnitId: string;
  gregorianDate: string;
  shamsiDate: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  activityId: string;
  projectId: string;
  summary: string;
  challenges: string;
  nextDayPlan: string;
  status: 'submitted' | 'reviewed' | 'approved';
  orgId: string;
}

export interface ApprovalStep {
  stage: number;
  stageTitle: string;
  approverRole: UserRole;
  approverName: string;
  status: 'pending' | 'approved' | 'rejected';
  comment: string;
  actedAtShamsi: string;
}

export interface DocumentRecord {
  id: string;
  docCode: string;
  title: string;
  category: string;
  version: string;
  fileName: string;
  fileSizeKb: number;
  projectId: string;
  internalUnitId: string;
  uploadedByEmployeeId: string;
  uploadedByUid: string;
  uploadedDate: string;
  currentStage: number;
  overallStatus: 'draft' | 'in_review' | 'approved' | 'rejected';
  approvalSteps: ApprovalStep[];
  description: string;
  orgId: string;
}

export interface MeetingActionItem {
  id: string;
  title: string;
  assigneeEmployeeId: string;
  dueDate: string;
  convertedActivityId: string;
  convertedActivityCode: string;
  isConverted: boolean;
}

export interface MeetingRecord {
  id: string;
  meetingCode: string;
  title: string;
  gregorianDate: string;
  shamsiDate: string;
  startTime: string;
  endTime: string;
  location: string;
  projectId: string;
  internalUnitId: string;
  organizerEmployeeId: string;
  attendeeIds: string[];
  status: 'scheduled' | 'completed' | 'cancelled';
  minutesSummary: string;
  actionItems: MeetingActionItem[];
  orgId: string;
}

export interface EventStaffAssignment {
  id: string;
  employeeId: string;
  duty: string;
}

export interface EventResourceItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  estimatedCostRial: number;
  actualCostRial: number;
  status: 'planned' | 'procured' | 'ready';
}

export interface EventChecklistItem {
  id: string;
  title: string;
  assigneeEmployeeId: string;
  dueDate: string;
  isDone: boolean;
  reminderActive: boolean;
}

export interface EventRecord {
  id: string;
  eventCode: string;
  title: string;
  eventDate: string;
  shamsiDate: string;
  venue: string;
  internalUnitId: string;
  projectId: string;
  status: 'planning' | 'active' | 'completed';
  budgetRial: number;
  spentRial: number;
  staffAssignments: EventStaffAssignment[];
  resources: EventResourceItem[];
  checklists: EventChecklistItem[];
  notes: string;
  orgId: string;
}

export interface NotificationItem {
  id: string;
  recipientUid: string;
  title: string;
  message: string;
  category: 'task' | 'payment' | 'document' | 'meeting' | 'event' | 'telegram';
  isRead: boolean;
  createdAtShamsi: string;
  targetTab: NavTab;
  orgId: string;
}

export interface SystemSetting {
  id: string;
  settingKey: string;
  seeded: boolean;
  telegramEnabled: boolean;
  telegramChatId: string;
  telegramNotifyTasks: boolean;
  telegramNotifyPayments: boolean;
  telegramNotifyChecklists: boolean;
  lastTestResult: string;
  updatedAt: string;
  orgId: string;
}

export type NavTab =
  | 'dashboard'
  | 'tasks'
  | 'kanban'
  | 'gantt'
  | 'daily_reports'
  | 'projects'
  | 'finance'
  | 'documents'
  | 'meetings'
  | 'events'
  | 'analytics'
  | 'lookups'
  | 'settings';

export const TAB_REQUIRED_PERMISSION: Record<NavTab, PermissionKey> = {
  dashboard: 'view_dashboard',
  analytics: 'view_analytics',
  tasks: 'view_tasks',
  kanban: 'view_kanban_gantt',
  gantt: 'view_kanban_gantt',
  daily_reports: 'view_daily_reports',
  projects: 'view_projects',
  finance: 'view_finance',
  documents: 'view_documents',
  meetings: 'view_meetings',
  events: 'view_events',
  lookups: 'view_lookups',
  settings: 'view_settings',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'مدیر سیستم',
  unit_manager: 'مدیر واحد',
  finance: 'مسئول امور مالی',
  employee: 'کارشناس / کارمند',
};

export const DEFAULT_DASHBOARD_WIDGETS = [
  'kpi_overview',
  'progress_trend',
  'unit_workload',
  'finance_summary',
  'open_reminders',
  'recent_activities',
];
