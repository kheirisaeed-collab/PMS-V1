import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  CheckSquare,
  KanbanSquare,
  GanttChartSquare,
  ClipboardCheck,
  FolderKanban,
  Wallet,
  FileCheck2,
  CalendarDays,
  CalendarCheck2,
  BarChart3,
  Database,
  Settings,
  Bell,
  LogOut,
  Menu,
  X,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { LoginPage } from './components/LoginPage';
import { DashboardView } from './components/DashboardView';
import { TasksView } from './components/TasksView';
import { KanbanGanttView } from './components/KanbanGanttView';
import { DailyReportsView } from './components/DailyReportsView';
import { ProjectsContractsView } from './components/ProjectsContractsView';
import { FinanceView } from './components/FinanceView';
import { DocumentsView } from './components/DocumentsView';
import { MeetingsView } from './components/MeetingsView';
import { EventsView } from './components/EventsView';
import { AnalyticsView } from './components/AnalyticsView';
import { LookupsView } from './components/LookupsView';
import { SettingsView } from './components/SettingsView';
import { DELEGATION_RANK_LABELS, ROLE_LABELS, type NavTab } from './types/models';
import { formatShamsiLong, toPersianDigits, todayGregorian } from './utils/jalali';

interface NavGroup {
  groupTitle: string;
  items: Array<{ key: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupTitle: 'پایش و مدیریت',
    items: [
      { key: 'dashboard', label: 'داشبورد مدیریتی', icon: LayoutDashboard },
      { key: 'analytics', label: 'گزارش‌های تحلیلی', icon: BarChart3 },
    ],
  },
  {
    groupTitle: 'پروژه و وظایف',
    items: [
      { key: 'tasks', label: 'وظایف و ارجاعات', icon: CheckSquare },
      { key: 'kanban', label: 'نمودار کارتی (کانبان)', icon: KanbanSquare },
      { key: 'gantt', label: 'نمودار گانت شمسی', icon: GanttChartSquare },
      { key: 'daily_reports', label: 'گزارش فعالیت روزانه', icon: ClipboardCheck },
      { key: 'projects', label: 'پروژه‌ها، قراردادها و پرسنل', icon: FolderKanban },
    ],
  },
  {
    groupTitle: 'ماژول‌های موازی',
    items: [
      { key: 'finance', label: 'مالی، فاکتور و پرداخت', icon: Wallet },
      { key: 'documents', label: 'مستندات و تاییدیه‌ها', icon: FileCheck2 },
      { key: 'meetings', label: 'جلسات و صورتجلسات', icon: CalendarDays },
      { key: 'events', label: 'همایش‌ها و ایونت‌ها', icon: CalendarCheck2 },
    ],
  },
  {
    groupTitle: 'پیکربندی سامانه',
    items: [
      { key: 'lookups', label: 'اطلاعات پایه', icon: Database },
      { key: 'settings', label: 'تنظیمات، تلگرام و استقرار', icon: Settings },
    ],
  },
];

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: 'داشبورد مدیریتی و شخصی‌سازی‌شده',
  analytics: 'گزارش‌گیری پیشرفته و نمودارهای آماری',
  tasks: 'مدیریت وظایف، زیر‌وظایف و ارجاعات سطح‌به‌سطح',
  kanban: 'برد کارتی (کانبان) وضعیت وظایف',
  gantt: 'نمودار گانت و زمان‌بندی شمسی',
  daily_reports: 'ثبت و بررسی گزارش فعالیت روزانه کارکنان',
  projects: 'پروژه‌ها، قراردادها و مدیریت کارکنان',
  finance: 'مدیریت مالی، فاکتورها، پیگیری‌ها و پرداخت‌ها',
  documents: 'مدیریت مستندات و تاییدیه چندمرحله‌ای',
  meetings: 'برنامه‌ریزی جلسات و تبدیل مصوبات به وظیفه',
  events: 'مدیریت همایش‌ها، منابع، مالی و چک‌لیست‌ها',
  lookups: 'مدیریت اطلاعات پایه',
  settings: 'تنظیمات دسترسی، اتصال تلگرام و راهنمای استقرار سرور',
};

const MainShell: React.FC = () => {
  const {
    authReady,
    isAuthenticated,
    user,
    profile,
    loadingData,
    dataError,
    toast,
    notifications,
    markNotificationRead,
    refreshAll,
    signOutSession,
    effectiveRole,
    effectiveDelegationRank,
    canAccessTab,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleNavGroups = useMemo(() => {
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessTab(item.key)),
    })).filter((group) => group.items.length > 0);
  }, [canAccessTab]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (!canAccessTab(activeTab)) {
      const firstAllowed = visibleNavGroups[0]?.items[0]?.key || 'dashboard';
      setActiveTab(firstAllowed);
    }
  }, [isAuthenticated, activeTab, canAccessTab, visibleNavGroups]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#0F2942] text-white flex items-center justify-center font-bold text-lg mx-auto">
            ج
          </div>
          <p className="text-xs text-slate-500">در حال آماده‌سازی نشست کاربری سامانه مدیریت جرقه...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  const accessibleNotifications = notifications.filter((n) => canAccessTab(n.targetTab));
  const unreadCount = accessibleNotifications.filter((n) => !n.isRead).length;

  const handleSelectTab = (tab: NavTab) => {
    if (!canAccessTab(tab)) return;
    setActiveTab(tab);
    setSidebarOpen(false);
    setNotifOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex" dir="rtl">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Right Sidebar Navigation (264px) */}
      <aside
        className={`fixed lg:sticky top-0 right-0 z-50 h-screen w-[264px] shrink-0 bg-[#0F2942] text-slate-100 flex flex-col transition-transform duration-200 no-print ${
          sidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#0D9488] text-white flex items-center justify-center font-bold text-base shrink-0">
              ج
            </div>
            <span className="text-sm font-bold text-white whitespace-nowrap">سامانه مدیریت جرقه</span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {visibleNavGroups.map((group) => (
            <div key={group.groupTitle} className="space-y-1">
              <p className="px-3 text-[11px] font-medium text-slate-400 mb-1.5">{group.groupTitle}</p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelectTab(item.key)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#0D9488] text-white'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-white truncate">
              {profile?.displayName || user?.displayName || 'کاربر سامانه'}
            </p>
            <p className="text-[11px] text-teal-300 mt-0.5">{ROLE_LABELS[effectiveRole]}</p>
            <p className="text-[10px] text-slate-400 mt-0.5 truncate">
              {DELEGATION_RANK_LABELS[effectiveDelegationRank] || ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOutSession()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs text-slate-200 bg-white/10 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            خروج از حساب کاربری
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-8 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-[#0F2942] rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-[#0F2942] truncate">{TAB_TITLES[activeTab]}</h1>
              <p className="text-[11px] text-slate-500 tabular-nums hidden sm:block">
                {formatShamsiLong(todayGregorian())}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="p-2 text-slate-500 hover:text-[#0F2942] rounded-lg hover:bg-slate-100 cursor-pointer"
              title="بروزرسانی داده‌ها"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin text-teal-600' : ''}`} />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative p-2 text-slate-600 hover:text-[#0F2942] rounded-lg hover:bg-slate-100 cursor-pointer"
                title="مرکز اعلان‌ها و یادآورها"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 left-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {toPersianDigits(unreadCount)}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute left-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F2942]">اعلان‌ها و یادآورهای سامانه</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {accessibleNotifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-400">اعلانی ثبت نشده است.</p>
                    ) : (
                      accessibleNotifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            void markNotificationRead(n.id);
                            handleSelectTab(n.targetTab);
                          }}
                          className={`w-full p-3.5 text-right hover:bg-slate-50 transition-colors cursor-pointer ${
                            !n.isRead ? 'bg-teal-50/40' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#0F2942]">{n.title}</span>
                            <span className="text-[10px] text-slate-400 tabular-nums">
                              {toPersianDigits(n.createdAtShamsi)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {canAccessTab('tasks') && (
              <button
                type="button"
                onClick={() => handleSelectTab('tasks')}
                className="hidden sm:inline-flex items-center px-3.5 py-2 text-xs font-medium bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                مدیریت وظایف
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {dataError && (
            <div className="mb-5 p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
              {dataError}
            </div>
          )}

          {loadingData && activeTab === 'dashboard' ? (
            <div className="space-y-4">
              <div className="h-20 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
                ))}
              </div>
            </div>
          ) : !canAccessTab(activeTab) ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
              <h2 className="text-sm font-bold text-[#0F2942]">عدم دسترسی به این بخش</h2>
              <p className="text-xs text-slate-500">
                نقش و مجوزهای فعلی شما اجازه مشاهده این صفحه را نمی‌دهد.
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && <DashboardView onNavigate={handleSelectTab} />}
              {activeTab === 'analytics' && <AnalyticsView />}
              {activeTab === 'tasks' && <TasksView />}
              {activeTab === 'kanban' && <KanbanGanttView key="kanban" initialMode="kanban" />}
              {activeTab === 'gantt' && <KanbanGanttView key="gantt" initialMode="gantt" />}
              {activeTab === 'daily_reports' && <DailyReportsView />}
              {activeTab === 'projects' && <ProjectsContractsView />}
              {activeTab === 'finance' && <FinanceView />}
              {activeTab === 'documents' && <DocumentsView />}
              {activeTab === 'meetings' && <MeetingsView />}
              {activeTab === 'events' && <EventsView />}
              {activeTab === 'lookups' && <LookupsView />}
              {activeTab === 'settings' && <SettingsView />}
            </>
          )}
        </main>
      </div>

      {/* Completion Toast */}
      {toast && (
        <div className="fixed bottom-5 left-5 z-50 no-print">
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-medium shadow-md ${
              toast.tone === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-[#0F2942] border-[#173A5C] text-white'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceProvider>
        <MainShell />
      </WorkspaceProvider>
    </ErrorBoundary>
  );
}
