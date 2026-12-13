import React, { useMemo, useState } from 'react';
import { ClipboardCheck, Plus, CheckCircle2, Trash2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { computeDuration, formatShamsiDisplay, toPersianDigits, todayGregorian } from '../utils/jalali';
import { ShamsiDateInput } from './ShamsiDateInput';

export const DailyReportsView: React.FC = () => {
  const {
    dailyReports,
    activities,
    projects,
    employees,
    profile,
    getEmployeeName,
    getProjectTitle,
    getLookupTitle,
    saveDailyReport,
    deleteDailyReport,
    canManageUnit,
    showToast,
  } = useWorkspace();

  const [gDate, setGDate] = useState(todayGregorian());
  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('16:30');
  const [projectId, setProjectId] = useState(projects[0]?.id || '');
  const [activityId, setActivityId] = useState('');
  const [summary, setSummary] = useState('');
  const [challenges, setChallenges] = useState('');
  const [nextDayPlan, setNextDayPlan] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('all');

  const previewDur = computeDuration(startTime, endTime);

  const filteredReports = useMemo(
    () =>
      dailyReports.filter((r) => (employeeFilter === 'all' ? true : r.employeeId === employeeFilter)),
    [dailyReports, employeeFilter]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) {
      showToast('وارد کردن شرح فعالیت‌های امروز الزامی است.', 'error');
      return;
    }
    await saveDailyReport({
      gregorianDate: gDate,
      startTime,
      endTime,
      projectId,
      activityId,
      summary: summary.trim(),
      challenges: challenges.trim(),
      nextDayPlan: nextDayPlan.trim(),
      employeeId: profile?.employeeId || employees[0]?.id || 'emp_1',
      internalUnitId: profile?.internalUnitId || 'unit_1',
    });
    setSummary('');
    setChallenges('');
    setNextDayPlan('');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Daily Activity Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 self-start"
      >
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-teal-700" />
            ثبت گزارش فعالیت روزانه کارمند
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            محاسبه خودکار ساعات کارکرد ({toPersianDigits(previewDur.durationHours)} ساعت) و ثبت با تاریخ شمسی
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <ShamsiDateInput label="تاریخ گزارش (شمسی)" value={gDate} onChange={setGDate} />
          <div>
            <label className="block font-medium text-slate-600 mb-1">پروژه مرتبط</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            >
              <option value="">فعالیت عمومی سازمان</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">ساعت شروع کار</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">ساعت پایان کار</label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium text-slate-600 mb-1">اتصال به وظیفه خاص (اختیاری)</label>
            <select
              value={activityId}
              onChange={(e) => setActivityId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            >
              <option value="">بدون اتصال مستقیم</option>
              {activities.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.activityCode} - {a.workDescription.slice(0, 60)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-600 mb-1">شرح اقدامات انجام‌شده امروز *</label>
            <textarea
              rows={3}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="مهم‌ترین خروجی‌ها و کارهای انجام‌شده امروز را بنویسید..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">موانع یا چالش‌های احتمالی</label>
            <input
              type="text"
              value={challenges}
              onChange={(e) => setChallenges(e.target.value)}
              placeholder="در صورت وجود مانع یا نیاز به هماهنگی ذکر کنید..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">برنامه کاری روز آینده</label>
            <input
              type="text"
              value={nextDayPlan}
              onChange={(e) => setNextDayPlan(e.target.value)}
              placeholder="اولویت‌های کاری فردا..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-medium bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          ثبت گزارش فعالیت روزانه
        </button>
      </form>

      {/* Submitted Daily Reports Feed */}
      <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0F2942]">فهرست گزارش‌های روزانه ثبت‌شده</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              امکان بررسی و تایید توسط مدیر واحد و تجمیع خودکار ساعات کارکرد در گزارش تحلیلی
            </p>
          </div>
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">همه کارکنان</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}
              </option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredReports.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-400">گزارش روزانه‌ای ثبت نشده است.</p>
          ) : (
            filteredReports.map((rep) => (
              <div key={rep.id} className="p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-[#0F2942]">{getEmployeeName(rep.employeeId)}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500">{getLookupTitle(rep.internalUnitId)}</span>
                      <span className="text-slate-300">·</span>
                      <span className="tabular-nums text-slate-600">{formatShamsiDisplay(rep.gregorianDate)}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      ساعت {toPersianDigits(rep.startTime)} تا {toPersianDigits(rep.endTime)} ({toPersianDigits(rep.durationHours)} ساعت)
                      {rep.projectId ? ` · ${getProjectTitle(rep.projectId)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        rep.status === 'approved' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {rep.status === 'approved' ? 'تاییدشده' : 'ثبت‌شده'}
                    </span>
                    {canManageUnit && rep.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => void saveDailyReport({ ...rep, status: 'approved' })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md hover:bg-emerald-100 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        تایید مدیر
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void deleteDailyReport(rep.id)}
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-800 leading-relaxed">{rep.summary}</p>
                {(rep.challenges || rep.nextDayPlan) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-[11px]">
                    {rep.challenges && (
                      <div>
                        <span className="text-slate-400">چالش‌ها: </span>
                        <span className="text-slate-700">{rep.challenges}</span>
                      </div>
                    )}
                    {rep.nextDayPlan && (
                      <div>
                        <span className="text-slate-400">برنامه فردا: </span>
                        <span className="text-slate-700">{rep.nextDayPlan}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
