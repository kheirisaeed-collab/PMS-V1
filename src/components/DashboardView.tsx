import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  SlidersHorizontal,
  ArrowUpLeft,
  Clock,
  CheckCircle2,
  AlertCircle,
  Wallet,
  CalendarClock,
  X,
  ArrowUp,
  ArrowDown,
  FileSpreadsheet,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { DEFAULT_DASHBOARD_WIDGETS, ROLE_LABELS, type NavTab } from '../types/models';
import {
  formatCompactRial,
  formatRial,
  formatShamsiDisplay,
  toPersianDigits,
  todayGregorian,
} from '../utils/jalali';
import { ShamsiDateInput } from './ShamsiDateInput';
import { exportRowsToExcel } from '../utils/exportUtils';

const WIDGET_LABELS: Record<string, string> = {
  kpi_overview: 'شاخص‌های کلیدی عملکرد (KPI)',
  progress_trend: 'نمودار روند پیشرفت کارها',
  unit_workload: 'توزیع بار کاری واحدهای سازمانی',
  finance_summary: 'وضعیت مالی فاکتورها و مانده حساب‌ها',
  open_reminders: 'یادآورهای پرداخت، چک‌لیست و تاییدیه‌ها',
  recent_activities: 'آخرین وظایف و ارجاعات فعال',
};

interface DrillDownState {
  title: string;
  subtitle: string;
  targetTab: NavTab;
  items: Array<{ id: string; code: string; title: string; meta: string; statusText: string }>;
}

export const DashboardView: React.FC<{ onNavigate: (tab: NavTab) => void }> = ({ onNavigate }) => {
  const {
    profile,
    activities,
    invoices,
    documents,
    events,
    dailyReports,
    getLookupList,
    getLookupTitle,
    getEmployeeName,
    getProjectTitle,
    isStatusClosed,
    updateDashboardWidgets,
    effectiveRole,
    hasPermission,
    canAccessTab,
  } = useWorkspace();

  const canViewFinance = hasPermission('view_finance');

  const [scopeMode, setScopeMode] = useState<'org' | 'personal'>(
    effectiveRole === 'employee' ? 'personal' : 'org'
  );
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [drillDown, setDrillDown] = useState<DrillDownState | null>(null);

  const units = getLookupList('lkp_InternalUnits');
  const statuses = getLookupList('lkp_ExecutionStatuses');

  const activeWidgets =
    profile?.dashboardWidgets && profile.dashboardWidgets.length > 0
      ? profile.dashboardWidgets
      : DEFAULT_DASHBOARD_WIDGETS;

  const filteredActivities = useMemo(() => {
    return activities.filter((a) => {
      if (scopeMode === 'personal' && profile?.employeeId && a.employeeId !== profile.employeeId) {
        return false;
      }
      if (unitFilter !== 'all' && a.internalUnitId !== unitFilter) return false;
      if (dateFrom && a.gregorianDate < dateFrom) return false;
      if (dateTo && a.gregorianDate > dateTo) return false;
      return true;
    });
  }, [activities, scopeMode, profile?.employeeId, unitFilter, dateFrom, dateTo]);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (dateFrom && inv.issueDate < dateFrom) return false;
      if (dateTo && inv.issueDate > dateTo) return false;
      return true;
    });
  }, [invoices, dateFrom, dateTo]);

  const kpis = useMemo(() => {
    const total = filteredActivities.length;
    const closed = filteredActivities.filter((a) => isStatusClosed(a.executionStatusId)).length;
    const open = total - closed;
    const avgProgress =
      total > 0
        ? Math.round(filteredActivities.reduce((s, a) => s + a.progressPercent, 0) / total)
        : 0;
    const avgPending =
      open > 0
        ? Math.round(
            filteredActivities
              .filter((a) => !isStatusClosed(a.executionStatusId))
              .reduce((s, a) => s + a.pendingDays, 0) / open
          )
        : 0;
    const totalInvoiceAmount = filteredInvoices.reduce((s, i) => s + i.amountRial, 0);
    const totalRemaining = filteredInvoices.reduce((s, i) => s + i.remainingBalance, 0);
    const totalPaid = filteredInvoices.reduce((s, i) => s + i.totalPrepayment, 0);
    const openChecklists = events.reduce(
      (sum, ev) => sum + ev.checklists.filter((c) => !c.isDone).length,
      0
    );
    const pendingDocs = documents.filter((d) => d.overallStatus === 'in_review').length;

    return {
      total,
      closed,
      open,
      avgProgress,
      avgPending,
      totalInvoiceAmount,
      totalRemaining,
      totalPaid,
      openChecklists,
      pendingDocs,
    };
  }, [filteredActivities, filteredInvoices, events, documents, isStatusClosed]);

  // Trend chart by Shamsi date
  const trendData = useMemo(() => {
    const map = new Map<string, { date: string; sortKey: string; total: number; done: number; avgProg: number; progSum: number }>();
    for (const act of filteredActivities) {
      const key = act.gregorianDate;
      const existing = map.get(key) || {
        date: formatShamsiDisplay(act.gregorianDate),
        sortKey: key,
        total: 0,
        done: 0,
        avgProg: 0,
        progSum: 0,
      };
      existing.total += 1;
      if (isStatusClosed(act.executionStatusId)) existing.done += 1;
      existing.progSum += act.progressPercent;
      existing.avgProg = Math.round(existing.progSum / existing.total);
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [filteredActivities, isStatusClosed]);

  // Unit workload bar chart
  const unitData = useMemo(() => {
    return units.map((u) => {
      const unitActs = filteredActivities.filter((a) => a.internalUnitId === u.id);
      const done = unitActs.filter((a) => isStatusClosed(a.executionStatusId)).length;
      return {
        unitId: u.id,
        name: u.title.replace('واحد ', ''),
        باز: unitActs.length - done,
        تکمیل‌شده: done,
        کل: unitActs.length,
      };
    });
  }, [units, filteredActivities, isStatusClosed]);

  // Finance pie chart
  const financeChartData = useMemo(
    () => [
      { name: 'پرداخت‌شده', value: kpis.totalPaid, color: '#0D9488' },
      { name: 'مانده قابل وصول', value: kpis.totalRemaining, color: '#0F2942' },
    ],
    [kpis.totalPaid, kpis.totalRemaining]
  );

  // Reminders list combining overdue invoices, open event checklists, pending docs, overdue tasks
  const reminders = useMemo(() => {
    const today = todayGregorian();
    const list: Array<{
      id: string;
      kind: string;
      title: string;
      meta: string;
      severity: 'high' | 'medium';
      tab: NavTab;
    }> = [];

    if (canViewFinance) {
      for (const inv of invoices) {
        if (inv.remainingBalance > 0 && (inv.paymentStatus === 'overdue' || (inv.reminderDate && inv.reminderDate <= today))) {
          list.push({
            id: `rem_inv_${inv.id}`,
            kind: 'یادآور مالی',
            title: `پیگیری فاکتور ${inv.invoiceNumber} (${formatCompactRial(inv.remainingBalance)} مانده)`,
            meta: `${getProjectTitle(inv.projectId)} · سررسید ${formatShamsiDisplay(inv.actionDate)}`,
            severity: inv.paymentStatus === 'overdue' ? 'high' : 'medium',
            tab: 'finance',
          });
        }
      }
    }

    if (canAccessTab('events')) {
      for (const ev of events) {
        for (const chk of ev.checklists) {
          if (!chk.isDone && chk.reminderActive) {
            list.push({
              id: `rem_evt_${chk.id}`,
              kind: 'چک‌لیست همایش',
              title: chk.title,
              meta: `${ev.title} · مسئول: ${getEmployeeName(chk.assigneeEmployeeId)} · مهلت ${formatShamsiDisplay(chk.dueDate)}`,
              severity: chk.dueDate < today ? 'high' : 'medium',
              tab: 'events',
            });
          }
        }
      }
    }

    if (canAccessTab('documents')) {
      for (const docItem of documents) {
        if (docItem.overallStatus === 'in_review') {
          list.push({
            id: `rem_doc_${docItem.id}`,
            kind: 'تاییدیه سند',
            title: `سند ${docItem.docCode}: ${docItem.title}`,
            meta: `مرحله ${toPersianDigits(docItem.currentStage)} از ${toPersianDigits(docItem.approvalSteps.length)}`,
            severity: 'medium',
            tab: 'documents',
          });
        }
      }
    }

    for (const act of filteredActivities) {
      if (!isStatusClosed(act.executionStatusId) && act.actionDueDate && act.actionDueDate < today) {
        list.push({
          id: `rem_act_${act.id}`,
          kind: 'وظیفه دارای تاخیر',
          title: `${act.activityCode}: ${act.workDescription}`,
          meta: `${getEmployeeName(act.employeeId)} · ${toPersianDigits(act.pendingDays)} روز معطل`,
          severity: 'high',
          tab: 'tasks',
        });
      }
    }

    return list.slice(0, 8);
  }, [invoices, events, documents, filteredActivities, isStatusClosed, getProjectTitle, getEmployeeName, canViewFinance, canAccessTab]);

  const toggleWidget = (key: string) => {
    const next = activeWidgets.includes(key)
      ? activeWidgets.filter((k) => k !== key)
      : [...activeWidgets, key];
    if (next.length === 0) return;
    void updateDashboardWidgets(next);
  };

  const moveWidget = (key: string, dir: -1 | 1) => {
    const idx = activeWidgets.indexOf(key);
    if (idx < 0) return;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= activeWidgets.length) return;
    const copy = [...activeWidgets];
    [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
    void updateDashboardWidgets(copy);
  };

  const openActivityDrillDown = (title: string, subtitle: string, list: typeof filteredActivities) => {
    setDrillDown({
      title,
      subtitle,
      targetTab: 'tasks',
      items: list.map((a) => ({
        id: a.id,
        code: a.activityCode,
        title: a.workDescription,
        meta: `${getEmployeeName(a.employeeId)} · ${getLookupTitle(a.internalUnitId)} · ${formatShamsiDisplay(a.gregorianDate)}`,
        statusText: `${getLookupTitle(a.executionStatusId)} (${toPersianDigits(a.progressPercent)}٪)`,
      })),
    });
  };

  const handleQuickExport = () => {
    const rows = filteredActivities.map((a) => ({
      کد_فعالیت: a.activityCode,
      تاریخ_شمسی: a.shamsiDate,
      شرح_فعالیت: a.workDescription,
      مسئول: getEmployeeName(a.employeeId),
      واحد_داخلی: getLookupTitle(a.internalUnitId),
      پروژه: getProjectTitle(a.projectId),
      وضعیت_اجرا: getLookupTitle(a.executionStatusId),
      درصد_پیشرفت: a.progressPercent,
      روزهای_معطل: a.pendingDays,
      مدت_ساعت: a.durationHours,
    }));
    exportRowsToExcel(rows, 'خلاصه_داشبورد', 'Jaraqeh_Dashboard');
  };

  return (
    <div className="space-y-6">
      {/* Executive Control Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>{ROLE_LABELS[effectiveRole]}</span>
            <span aria-hidden="true">·</span>
            <span>{profile?.displayName}</span>
            <span aria-hidden="true">·</span>
            <span>{toPersianDigits(dailyReports.length)} گزارش روزانه ثبت‌شده</span>
          </div>
          <h2 className="text-lg font-bold text-[#0F2942]">
            {scopeMode === 'org' ? 'داشبورد راهبری کل سازمان' : 'میز کار اختصاصی من'}
          </h2>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {/* Role View Toggle */}
          <div className="flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setScopeMode('org')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                scopeMode === 'org' ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              نمای مدیریتی کل
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('personal')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                scopeMode === 'personal' ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              وظایف شخصی من
            </button>
          </div>

          <div className="w-40">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">واحد سازمانی</label>
            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-teal-600"
            >
              <option value="all">همه واحدها</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.title}
                </option>
              ))}
            </select>
          </div>

          <ShamsiDateInput label="از تاریخ شمسی" value={dateFrom} onChange={setDateFrom} className="w-44" />
          <ShamsiDateInput label="تا تاریخ شمسی" value={dateTo} onChange={setDateTo} className="w-44" />

          {(unitFilter !== 'all' || dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setUnitFilter('all');
                setDateFrom('');
                setDateTo('');
              }}
              className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg whitespace-nowrap cursor-pointer"
            >
              حذف فیلتر
            </button>
          )}

          <button
            type="button"
            onClick={handleQuickExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
            خروجی اکسل
          </button>

          <button
            type="button"
            onClick={() => setCustomizeOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#173A5C] rounded-lg whitespace-nowrap cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            شخصی‌سازی داشبورد
          </button>
        </div>
      </div>

      {/* Personalization Panel */}
      {customizeOpen && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0F2942]">شخصی‌سازی ویجت‌های داشبورد</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                بخش‌های دلخواه خود را فعال یا جابه‌جا کنید؛ تنظیمات به صورت اختصاصی در حساب شما ذخیره می‌شود.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {Object.entries(WIDGET_LABELS)
              .filter(([key]) => (key === 'finance_summary' ? canViewFinance : true))
              .map(([key, label]) => {
              const enabled = activeWidgets.includes(key);
              const idx = activeWidgets.indexOf(key);
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 p-3 border border-slate-200 rounded-lg bg-slate-50/50"
                >
                  <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleWidget(key)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>{label}</span>
                  </label>
                  {enabled && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveWidget(key, -1)}
                        className="p-1 text-slate-500 hover:text-[#0F2942] disabled:opacity-30 cursor-pointer"
                        title="انتقال به بالا"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === activeWidgets.length - 1}
                        onClick={() => moveWidget(key, 1)}
                        className="p-1 text-slate-500 hover:text-[#0F2942] disabled:opacity-30 cursor-pointer"
                        title="انتقال به پایین"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dynamic Personalized Widgets Stack */}
      {activeWidgets.map((widgetKey) => {
        if (widgetKey === 'kpi_overview') {
          return (
            <div key={widgetKey} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() =>
                  openActivityDrillDown(
                    'وظایف فعال و در جریان',
                    'کلیک روی هر ردیف جهت رصد دقیق‌تر در ماژول وظایف',
                    filteredActivities.filter((a) => !isStatusClosed(a.executionStatusId))
                  )
                }
                className="bg-white border border-slate-200 rounded-xl p-5 text-right hover:border-teal-500 transition-colors group cursor-pointer"
              >
                <div className="flex items-center justify-between text-slate-500 text-xs">
                  <span>وظایف باز و در جریان</span>
                  <Clock className="w-4 h-4 text-teal-600" />
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-2xl font-bold text-[#0F2942] tabular-nums">
                    {toPersianDigits(kpis.open)}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    از کل {toPersianDigits(kpis.total)} وظیفه
                  </span>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>میانگین روزهای معطل: {toPersianDigits(kpis.avgPending)} روز</span>
                  <ArrowUpLeft className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-600" />
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  openActivityDrillDown(
                    'وظایف تکمیل‌شده و مختومه',
                    'وظایفی که به اتمام رسیده و شمارش روزهای معطلی در آن‌ها متوقف شده است',
                    filteredActivities.filter((a) => isStatusClosed(a.executionStatusId))
                  )
                }
                className="bg-white border border-slate-200 rounded-xl p-5 text-right hover:border-teal-500 transition-colors group cursor-pointer"
              >
                <div className="flex items-center justify-between text-slate-500 text-xs">
                  <span>میانگین پیشرفت و مختومه</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-2xl font-bold text-[#0F2942] tabular-nums">
                    {toPersianDigits(kpis.avgProgress)}٪
                  </span>
                  <span className="text-xs text-emerald-700 font-medium tabular-nums">
                    {toPersianDigits(kpis.closed)} مورد مختومه
                  </span>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>نرخ تحقق کل پروژه</span>
                  <ArrowUpLeft className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-600" />
                </div>
              </button>

              {canViewFinance && (
                <button
                  type="button"
                  onClick={() =>
                    setDrillDown({
                      title: 'فاکتورهای دارای مانده حساب',
                      subtitle: 'جزئیات مبالغ کل، پیش‌پرداخت و مانده قابل پیگیری',
                      targetTab: 'finance',
                      items: filteredInvoices
                        .filter((i) => i.remainingBalance > 0)
                        .map((i) => ({
                          id: i.id,
                          code: i.invoiceNumber,
                          title: i.invoiceDescription,
                          meta: `${getProjectTitle(i.projectId)} · سررسید ${formatShamsiDisplay(i.actionDate)}`,
                          statusText: `مانده: ${formatCompactRial(i.remainingBalance)}`,
                        })),
                    })
                  }
                  className="bg-white border border-slate-200 rounded-xl p-5 text-right hover:border-teal-500 transition-colors group cursor-pointer"
                >
                  <div className="flex items-center justify-between text-slate-500 text-xs">
                    <span>مانده حساب‌های مالی</span>
                    <Wallet className="w-4 h-4 text-[#0F2942]" />
                  </div>
                  <div className="mt-3 flex items-baseline justify-between">
                    <span className="text-xl font-bold text-[#0F2942] tabular-nums">
                      {formatCompactRial(kpis.totalRemaining)}
                    </span>
                  </div>
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span>کل فاکتورها: {formatCompactRial(kpis.totalInvoiceAmount)}</span>
                    <ArrowUpLeft className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-600" />
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate(canAccessTab('documents') ? 'documents' : 'tasks')}
                className="bg-white border border-slate-200 rounded-xl p-5 text-right hover:border-teal-500 transition-colors group cursor-pointer"
              >
                <div className="flex items-center justify-between text-slate-500 text-xs">
                  <span>تاییدیه‌های اسناد و چک‌لیست‌ها</span>
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-2xl font-bold text-[#0F2942] tabular-nums">
                    {toPersianDigits(kpis.pendingDocs + kpis.openChecklists)}
                  </span>
                  <span className="text-xs text-amber-700 font-medium">نیازمند اقدام</span>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {toPersianDigits(kpis.pendingDocs)} سند در انتظار · {toPersianDigits(kpis.openChecklists)} چک‌لیست باز
                  </span>
                  <ArrowUpLeft className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-600" />
                </div>
              </button>
            </div>
          );
        }

        if (widgetKey === 'progress_trend') {
          return (
            <div key={widgetKey} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F2942]">روند پیشرفت وظایف در بازه زمانی شمسی</h3>
                    <p className="text-xs text-slate-500 mt-0.5">مقایسه میانگین درصد پیشرفت و تعداد کارهای ثبت‌شده</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('analytics')}
                    className="text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap cursor-pointer"
                  >
                    گزارش تحلیلی کامل
                  </button>
                </div>
                <div className="h-64 w-full" dir="ltr">
                  {trendData.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      داده‌ای در بازه انتخابی ثبت نشده است.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="tealProgress" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0D9488" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#0D9488" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: '8px',
                            border: '1px solid #E2E8F0',
                            fontSize: '12px',
                            direction: 'rtl',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="avgProg"
                          name="میانگین پیشرفت (٪)"
                          stroke="#0D9488"
                          strokeWidth={2.5}
                          fill="url(#tealProgress)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#0F2942]">تفکیک وضعیت‌های اجرا</h3>
                  <p className="text-xs text-slate-500 mt-0.5">کلیک روی هر وضعیت جهت مشاهده وظایف آن</p>
                </div>
                <div className="space-y-2.5 my-4">
                  {statuses.map((st) => {
                    const matched = filteredActivities.filter((a) => a.executionStatusId === st.id);
                    const pct =
                      filteredActivities.length > 0
                        ? Math.round((matched.length / filteredActivities.length) * 100)
                        : 0;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          openActivityDrillDown(
                            `وظایف با وضعیت: ${st.title}`,
                            st.isClosed ? 'وضعیت بسته (شمارش تاخیر متوقف)' : 'وضعیت باز و در حال پیگیری',
                            matched
                          )
                        }
                        className="w-full text-right space-y-1.5 p-2 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800">{st.title}</span>
                          <span className="text-slate-500 tabular-nums">
                            {toPersianDigits(matched.length)} مورد ({toPersianDigits(pct)}٪)
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, backgroundColor: st.color || '#0D9488' }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('kanban')}
                  className="w-full py-2 text-xs font-medium text-[#0F2942] border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  مشاهده برد کارتی (کانبان)
                </button>
              </div>
            </div>
          );
        }

        if (widgetKey === 'unit_workload') {
          return (
            <div key={widgetKey} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className={`${canViewFinance ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white border border-slate-200 rounded-xl p-5`}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F2942]">عملکرد و بار کاری واحدهای سازمانی</h3>
                    <p className="text-xs text-slate-500 mt-0.5">تفکیک وظایف باز و تکمیل‌شده به تفکیک واحدهای داخلی سازمان</p>
                  </div>
                </div>
                <div className="h-60 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={unitData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }} />
                      <Bar dataKey="تکمیل‌شده" stackId="a" fill="#0D9488" radius={[0, 0, 0, 0]} />
                      <Bar dataKey="باز" stackId="a" fill="#0F2942" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {canViewFinance && (
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#0F2942]">تراز مالی فاکتورها</h3>
                      <button
                        type="button"
                        onClick={() => onNavigate('finance')}
                        className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                      >
                        بخش مالی
                      </button>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">نسبت پرداخت‌های ثبت‌شده به مانده کل فاکتورها</p>
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={financeChartData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={48}
                          outerRadius={72}
                          paddingAngle={3}
                        >
                          {financeChartData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(val) => formatRial(Number(val ?? 0))} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-slate-500">جمع پرداختی</span>
                      <p className="font-bold text-teal-700 tabular-nums mt-0.5">
                        {formatCompactRial(kpis.totalPaid)}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">مانده حساب</span>
                      <p className="font-bold text-[#0F2942] tabular-nums mt-0.5">
                        {formatCompactRial(kpis.totalRemaining)}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        }

        if (widgetKey === 'finance_summary') {
          if (!canViewFinance) return null;
          return (
            <div key={widgetKey} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#0F2942]">پایش سریع فاکتورها و وضعیت پرداخت</h3>
                  <p className="text-xs text-slate-500 mt-0.5">محاسبه لحظه‌ای پیش‌پرداخت و مانده حساب‌های فاکتورها</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('finance')}
                  className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                >
                  مدیریت فاکتورها
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="py-2.5 px-4 text-right font-semibold">شماره فاکتور</th>
                      <th className="py-2.5 px-4 text-right font-semibold">شرح / پروژه</th>
                      <th className="py-2.5 px-4 text-right font-semibold">مبلغ کل</th>
                      <th className="py-2.5 px-4 text-right font-semibold">پرداخت‌شده</th>
                      <th className="py-2.5 px-4 text-right font-semibold">مانده</th>
                      <th className="py-2.5 px-4 text-right font-semibold">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredInvoices.slice(0, 5).map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-medium text-[#0F2942] mono-num">{inv.invoiceNumber}</td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-800">{inv.invoiceDescription}</div>
                          <div className="text-[11px] text-slate-500">
                            {getProjectTitle(inv.projectId)} · سررسید {formatShamsiDisplay(inv.actionDate)}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 tabular-nums text-slate-800">{formatRial(inv.amountRial)}</td>
                        <td className="py-2.5 px-4 tabular-nums text-teal-700">{formatRial(inv.totalPrepayment)}</td>
                        <td className="py-2.5 px-4 tabular-nums font-semibold text-[#0F2942]">
                          {formatRial(inv.remainingBalance)}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`font-medium ${
                              inv.paymentStatus === 'paid'
                                ? 'text-emerald-700'
                                : inv.paymentStatus === 'overdue'
                                  ? 'text-red-700'
                                  : inv.paymentStatus === 'partial'
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                            }`}
                          >
                            {inv.paymentStatus === 'paid'
                              ? 'تسویه‌شده'
                              : inv.paymentStatus === 'overdue'
                                ? 'معوق / فوری'
                                : inv.paymentStatus === 'partial'
                                  ? 'پرداخت جزئی'
                                  : 'در انتظار پرداخت'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }

        if (widgetKey === 'open_reminders') {
          return (
            <div key={widgetKey} className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-teal-700" />
                  <h3 className="text-sm font-bold text-[#0F2942]">یادآورهای فعال پرداخت‌ها، چک‌لیست‌ها و وظایف</h3>
                </div>
                <span className="text-xs text-slate-500 tabular-nums">
                  {toPersianDigits(reminders.length)} مورد فعال
                </span>
              </div>
              {reminders.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  تمامی پرداخت‌ها، چک‌لیست‌ها و اسناد در وضعیت عادی قرار دارند.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {reminders.map((rem) => (
                    <button
                      key={rem.id}
                      type="button"
                      onClick={() => onNavigate(rem.tab)}
                      className="w-full py-3 flex items-center justify-between gap-4 text-right hover:bg-slate-50/80 px-2 rounded-lg transition-colors cursor-pointer"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className={`font-semibold ${
                              rem.severity === 'high' ? 'text-red-700' : 'text-amber-700'
                            }`}
                          >
                            {rem.kind}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-medium text-slate-900">{rem.title}</span>
                        </div>
                        <p className="text-[11px] text-slate-500">{rem.meta}</p>
                      </div>
                      <ArrowUpLeft className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        }

        if (widgetKey === 'recent_activities') {
          return (
            <div key={widgetKey} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#0F2942]">آخرین وظایف و ارجاعات ثبت‌شده</h3>
                  <p className="text-xs text-slate-500 mt-0.5">پایش آخرین وظایف و ارجاعات فعال همراه با روزهای معطلی</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                >
                  مشاهده همه وظایف
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="py-2.5 px-4 text-right font-semibold">کد</th>
                      <th className="py-2.5 px-4 text-right font-semibold">شرح فعالیت</th>
                      <th className="py-2.5 px-4 text-right font-semibold">مسئول / واحد</th>
                      <th className="py-2.5 px-4 text-right font-semibold">تاریخ شمسی</th>
                      <th className="py-2.5 px-4 text-right font-semibold">مدت</th>
                      <th className="py-2.5 px-4 text-right font-semibold">معطلی</th>
                      <th className="py-2.5 px-4 text-right font-semibold">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredActivities.slice(0, 6).map((act) => {
                      const closed = isStatusClosed(act.executionStatusId);
                      return (
                        <tr
                          key={act.id}
                          onClick={() => onNavigate('tasks')}
                          className="hover:bg-slate-50/80 cursor-pointer"
                        >
                          <td className="py-2.5 px-4 mono-num font-semibold text-[#0F2942]">
                            {act.activityCode}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900 line-clamp-1">{act.workDescription}</div>
                            <div className="text-[11px] text-slate-500">
                              {getProjectTitle(act.projectId)} · سطح ارجاع {toPersianDigits(act.delegationLevel)}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="text-slate-800">{getEmployeeName(act.employeeId)}</div>
                            <div className="text-[11px] text-slate-500">{getLookupTitle(act.internalUnitId)}</div>
                          </td>
                          <td className="py-2.5 px-4 tabular-nums text-slate-700">
                            {formatShamsiDisplay(act.gregorianDate)}
                          </td>
                          <td className="py-2.5 px-4 mono-num text-slate-700">
                            {toPersianDigits(act.durationFormatted)}
                          </td>
                          <td className="py-2.5 px-4 tabular-nums">
                            <span className={closed ? 'text-slate-400' : act.pendingDays > 7 ? 'text-red-700 font-semibold' : 'text-slate-700'}>
                              {toPersianDigits(act.pendingDays)} روز
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-medium text-slate-800">
                            {getLookupTitle(act.executionStatusId)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }

        return null;
      })}

      {/* Drill-Down Detail Slide-Over */}
      {drillDown && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end" onClick={() => setDrillDown(null)}>
          <div
            className="w-full max-w-lg bg-white h-full border-r border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#0F2942]">{drillDown.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{drillDown.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrillDown(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-4">
              {drillDown.items.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-10">رکوردی در این بخش وجود ندارد.</p>
              ) : (
                drillDown.items.map((item) => (
                  <div key={item.id} className="py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="mono-num font-semibold text-[#0F2942]">{item.code}</span>
                      <span className="font-medium text-teal-700">{item.statusText}</span>
                    </div>
                    <p className="text-xs font-medium text-slate-900">{item.title}</p>
                    <p className="text-[11px] text-slate-500">{item.meta}</p>
                  </div>
                ))
              )}
            </div>
            <div className="p-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500 tabular-nums">
                {toPersianDigits(drillDown.items.length)} رکورد یافت شد
              </span>
              <button
                type="button"
                onClick={() => {
                  const target = drillDown.targetTab;
                  setDrillDown(null);
                  onNavigate(target);
                }}
                className="px-4 py-2 text-xs font-medium bg-[#0F2942] text-white rounded-lg hover:bg-[#173A5C] cursor-pointer"
              >
                ورود به صفحه کامل این بخش
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
