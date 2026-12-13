import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ShamsiDateInput } from './ShamsiDateInput';
import { formatCompactRial, formatRial, formatShamsiDisplay, toPersianDigits } from '../utils/jalali';
import { exportHtmlReportAsPdf, exportRowsToExcel } from '../utils/exportUtils';

export const AnalyticsView: React.FC = () => {
  const {
    activities,
    invoices,
    employees,
    projects,
    dailyReports,
    getLookupList,
    getLookupTitle,
    getEmployeeName,
    getProjectTitle,
    isStatusClosed,
    hasPermission,
  } = useWorkspace();

  const canViewFinance = hasPermission('view_finance');

  const [unitFilter, setUnitFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const units = getLookupList('lkp_InternalUnits');

  const filteredActivities = useMemo(() => {
    return activities.filter((a) => {
      if (unitFilter !== 'all' && a.internalUnitId !== unitFilter) return false;
      if (projectFilter !== 'all' && a.projectId !== projectFilter) return false;
      if (employeeFilter !== 'all' && a.employeeId !== employeeFilter) return false;
      if (dateFrom && a.gregorianDate < dateFrom) return false;
      if (dateTo && a.gregorianDate > dateTo) return false;
      return true;
    });
  }, [activities, unitFilter, projectFilter, employeeFilter, dateFrom, dateTo]);

  const employeeStats = useMemo(() => {
    return employees.map((emp) => {
      const empActs = filteredActivities.filter((a) => a.employeeId === emp.id);
      const closed = empActs.filter((a) => isStatusClosed(a.executionStatusId)).length;
      const hours = empActs.reduce((s, a) => s + a.durationHours, 0);
      const dailyHours = dailyReports
        .filter((d) => d.employeeId === emp.id)
        .reduce((s, d) => s + d.durationHours, 0);
      const avgProg = empActs.length
        ? Math.round(empActs.reduce((s, a) => s + a.progressPercent, 0) / empActs.length)
        : 0;
      const avgPending = empActs.length
        ? Math.round(empActs.reduce((s, a) => s + a.pendingDays, 0) / empActs.length)
        : 0;

      return {
        id: emp.id,
        name: emp.fullName,
        unit: getLookupTitle(emp.internalUnitId),
        total: empActs.length,
        closed,
        open: empActs.length - closed,
        hours: Math.round((hours + dailyHours) * 10) / 10,
        avgProg,
        avgPending,
      };
    });
  }, [employees, filteredActivities, dailyReports, isStatusClosed, getLookupTitle]);

  const unitPerformance = useMemo(() => {
    return units.map((u) => {
      const list = filteredActivities.filter((a) => a.internalUnitId === u.id);
      const avgProg = list.length
        ? Math.round(list.reduce((s, a) => s + a.progressPercent, 0) / list.length)
        : 0;
      const avgDelay = list.length
        ? Math.round(list.reduce((s, a) => s + a.pendingDays, 0) / list.length)
        : 0;
      return {
        name: u.title.replace('واحد ', ''),
        میانگین_پیشرفت: avgProg,
        میانگین_معطلی_روز: avgDelay,
        تعداد_وظایف: list.length,
      };
    });
  }, [units, filteredActivities]);

  const projectFinance = useMemo(() => {
    return projects.map((p) => {
      const projInvs = invoices.filter((i) => i.projectId === p.id);
      const total = projInvs.reduce((s, i) => s + i.amountRial, 0);
      const paid = projInvs.reduce((s, i) => s + i.totalPrepayment, 0);
      const remaining = projInvs.reduce((s, i) => s + i.remainingBalance, 0);
      return {
        projectId: p.id,
        name: p.projectCode,
        title: p.title,
        پرداخت‌شده_میلیون: Math.round(paid / 1_000_000),
        مانده_میلیون: Math.round(remaining / 1_000_000),
        total,
        paid,
        remaining,
      };
    });
  }, [projects, invoices]);

  const handleExportExcel = () => {
    const rows = filteredActivities.map((a) => ({
      کد_وظیفه: a.activityCode,
      تاریخ_شمسی: a.shamsiDate,
      شرح_فعالیت: a.workDescription,
      پروژه: getProjectTitle(a.projectId),
      واحد_داخلی: getLookupTitle(a.internalUnitId),
      مسئول: getEmployeeName(a.employeeId),
      اولویت: getLookupTitle(a.priorityId),
      وضعیت_اجرا: getLookupTitle(a.executionStatusId),
      درصد_پیشرفت: a.progressPercent,
      ساعات_کارکرد: a.durationHours,
      روزهای_معطل: a.pendingDays,
    }));
    exportRowsToExcel(rows, 'گزارش_تحلیلی_پیشرفته', 'Jaraqeh_Analytics');
  };

  const handleExportPdf = () => {
    exportHtmlReportAsPdf(
      'گزارش تحلیلی عملکرد وظایف و واحدهای سازمانی',
      `تعداد رکوردهای فیلترشده: ${toPersianDigits(filteredActivities.length)} وظیفه`,
      ['کد', 'تاریخ شمسی', 'شرح فعالیت', 'پروژه', 'مسئول', 'واحد', 'پیشرفت', 'روزهای معطل', 'وضعیت'],
      filteredActivities.map((a) => [
        a.activityCode,
        formatShamsiDisplay(a.gregorianDate),
        a.workDescription,
        getProjectTitle(a.projectId),
        getEmployeeName(a.employeeId),
        getLookupTitle(a.internalUnitId),
        `${toPersianDigits(a.progressPercent)}٪`,
        `${toPersianDigits(a.pendingDays)} روز`,
        getLookupTitle(a.executionStatusId),
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Advanced Multi-Filter Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F2942]">گزارش‌گیری پیشرفته و تحلیل آماری عملکرد</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              فیلتر ترکیبی بر اساس بازه زمانی شمسی، واحد سازمانی، پروژه و کارمند همراه با خروجی استاندارد اکسل و PDF
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-800 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
              خروجی اکسل
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0F2942] text-white rounded-lg hover:bg-[#173A5C] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              خروجی PDF فارسی
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">واحد سازمانی</label>
            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="all">همه واحدها</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">پروژه</label>
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="all">همه پروژه‌ها</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectCode} - {p.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">کارمند مسئول</label>
            <select
              value={employeeFilter}
              onChange={(e) => setEmployeeFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="all">همه کارکنان</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </select>
          </div>
          <ShamsiDateInput label="از تاریخ شمسی" value={dateFrom} onChange={setDateFrom} />
          <ShamsiDateInput label="تا تاریخ شمسی" value={dateTo} onChange={setDateTo} />
        </div>
      </div>

      {/* Charts Grid */}
      <div className={`grid grid-cols-1 ${canViewFinance ? 'lg:grid-cols-2' : ''} gap-4`}>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#0F2942]">میانگین پیشرفت در برابر روزهای معطلی واحدها</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">تحلیل بهره‌وری واحدهای داخلی سازمان</p>
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={unitPerformance} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="میانگین_پیشرفت" stroke="#0D9488" strokeWidth={2.5} />
                <Line type="monotone" dataKey="میانگین_معطلی_روز" stroke="#DC2626" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {canViewFinance && (
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-bold text-[#0F2942]">تحلیل مالی پروژه‌ها (میلیون ریال)</h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">مقایسه وصولی و مانده فاکتورها به تفکیک پروژه</p>
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projectFinance} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="پرداخت‌شده_میلیون" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="مانده_میلیون" fill="#0F2942" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* Employee Performance Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-[#0F2942]">ماتریس ارزیابی عملکرد کارکنان</h3>
          <p className="text-xs text-slate-500 mt-0.5">مجموع ساعات ثبت‌شده (وظایف + گزارش روزانه)، درصد پیشرفت و میانگین معطلی</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th className="py-2.5 px-4 text-right font-semibold">کارمند</th>
                <th className="py-2.5 px-4 text-right font-semibold">واحد داخلی</th>
                <th className="py-2.5 px-4 text-right font-semibold">کل وظایف</th>
                <th className="py-2.5 px-4 text-right font-semibold">مختومه</th>
                <th className="py-2.5 px-4 text-right font-semibold">در جریان</th>
                <th className="py-2.5 px-4 text-right font-semibold">ساعات کارکرد</th>
                <th className="py-2.5 px-4 text-right font-semibold">میانگین پیشرفت</th>
                <th className="py-2.5 px-4 text-right font-semibold">میانگین معطلی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employeeStats.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-semibold text-[#0F2942]">{row.name}</td>
                  <td className="py-2.5 px-4 text-slate-600">{row.unit}</td>
                  <td className="py-2.5 px-4 tabular-nums">{toPersianDigits(row.total)}</td>
                  <td className="py-2.5 px-4 tabular-nums text-emerald-700 font-medium">{toPersianDigits(row.closed)}</td>
                  <td className="py-2.5 px-4 tabular-nums text-amber-700">{toPersianDigits(row.open)}</td>
                  <td className="py-2.5 px-4 tabular-nums font-medium">{toPersianDigits(row.hours)} ساعت</td>
                  <td className="py-2.5 px-4 tabular-nums font-semibold text-teal-700">{toPersianDigits(row.avgProg)}٪</td>
                  <td className="py-2.5 px-4 tabular-nums text-slate-700">{toPersianDigits(row.avgPending)} روز</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Project Financial Summary Table */}
      {canViewFinance && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-[#0F2942]">خلاصه مالی پروژه‌ها و مانده قابل وصول</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-2.5 px-4 text-right font-semibold">پروژه</th>
                  <th className="py-2.5 px-4 text-right font-semibold">جمع فاکتورها</th>
                  <th className="py-2.5 px-4 text-right font-semibold">مجموع دریافتی</th>
                  <th className="py-2.5 px-4 text-right font-semibold">مانده حساب</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projectFinance.map((pf) => (
                  <tr key={pf.projectId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <span className="mono-num font-semibold text-[#0F2942]">{pf.name}</span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="text-slate-800">{pf.title}</span>
                    </td>
                    <td className="py-2.5 px-4 tabular-nums">{formatRial(pf.total)}</td>
                    <td className="py-2.5 px-4 tabular-nums text-teal-700 font-medium">{formatCompactRial(pf.paid)}</td>
                    <td className="py-2.5 px-4 tabular-nums font-semibold text-[#0F2942]">{formatCompactRial(pf.remaining)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
