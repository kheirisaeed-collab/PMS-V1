import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, KanbanSquare, GanttChartSquare, CornerDownLeft } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { Activity } from '../types/models';
import {
  addDaysGregorian,
  daysBetween,
  formatShamsiDisplay,
  toPersianDigits,
  todayGregorian,
} from '../utils/jalali';

export const KanbanGanttView: React.FC<{ initialMode: 'kanban' | 'gantt' }> = ({ initialMode }) => {
  const {
    activities,
    projects,
    employees,
    getLookupList,
    getLookupTitle,
    getEmployeeName,
    getProjectTitle,
    isStatusClosed,
    saveActivity,
  } = useWorkspace();

  const [mode, setMode] = useState<'kanban' | 'gantt'>(initialMode);
  const [unitFilter, setUnitFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');

  const statuses = getLookupList('lkp_ExecutionStatuses');
  const units = getLookupList('lkp_InternalUnits');

  const filtered = useMemo(() => {
    return activities.filter((a) => {
      if (unitFilter !== 'all' && a.internalUnitId !== unitFilter) return false;
      if (projectFilter !== 'all' && a.projectId !== projectFilter) return false;
      if (employeeFilter !== 'all' && a.employeeId !== employeeFilter) return false;
      return true;
    });
  }, [activities, unitFilter, projectFilter, employeeFilter]);

  const moveStatus = async (act: Activity, dir: -1 | 1) => {
    const idx = statuses.findIndex((s) => s.id === act.executionStatusId);
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= statuses.length) return;
    const nextStatus = statuses[nextIdx];
    await saveActivity({
      ...act,
      executionStatusId: nextStatus.id,
      completedDate: nextStatus.isClosed ? todayGregorian() : '',
      progressPercent: nextStatus.isClosed ? 100 : act.progressPercent,
    });
  };

  // Gantt timeline span calculation
  const ganttRange = useMemo(() => {
    if (filtered.length === 0) {
      const t = todayGregorian();
      return { start: addDaysGregorian(t, -10), totalDays: 30 };
    }
    let minD = filtered[0].gregorianDate;
    let maxD = filtered[0].resultDueDate || filtered[0].actionDueDate || filtered[0].gregorianDate;
    for (const a of filtered) {
      if (a.gregorianDate < minD) minD = a.gregorianDate;
      const endCandidate = a.completedDate || a.resultDueDate || a.actionDueDate || a.gregorianDate;
      if (endCandidate > maxD) maxD = endCandidate;
    }
    const start = addDaysGregorian(minD, -2);
    const span = Math.max(14, daysBetween(start, addDaysGregorian(maxD, 3)));
    return { start, totalDays: Math.min(span, 90) };
  }, [filtered]);

  const ganttMarkers = useMemo(() => {
    const step = Math.max(3, Math.floor(ganttRange.totalDays / 6));
    const arr: Array<{ offsetPct: number; label: string }> = [];
    for (let d = 0; d <= ganttRange.totalDays; d += step) {
      arr.push({
        offsetPct: (d / ganttRange.totalDays) * 100,
        label: formatShamsiDisplay(addDaysGregorian(ganttRange.start, d)),
      });
    }
    return arr;
  }, [ganttRange]);

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setMode('kanban')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'kanban' ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <KanbanSquare className="w-3.5 h-3.5" />
            نمودار کارتی (کانبان)
          </button>
          <button
            type="button"
            onClick={() => setMode('gantt')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'gantt' ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GanttChartSquare className="w-3.5 h-3.5" />
            نمودار گانت شمسی
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">همه واحدها</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.title}
              </option>
            ))}
          </select>
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">همه پروژه‌ها</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">همه کارکنان</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KANBAN BOARD */}
      {mode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {statuses.map((st, colIdx) => {
            const colTasks = filtered.filter((a) => a.executionStatusId === st.id);
            return (
              <div key={st.id} className="bg-slate-100/70 border border-slate-200 rounded-xl p-3 flex flex-col gap-3">
                <div className="flex items-center justify-between px-1 pb-2 border-b border-slate-200">
                  <div>
                    <h3 className="text-xs font-bold text-[#0F2942]">{st.title}</h3>
                    <p className="text-[11px] text-slate-500">
                      {st.isClosed ? 'توقف شمارش معطلی' : 'در حال پیگیری'}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-slate-600 tabular-nums">
                    {toPersianDigits(colTasks.length)}
                  </span>
                </div>

                <div className="space-y-2.5 flex-1">
                  {colTasks.length === 0 ? (
                    <div className="p-4 text-center text-[11px] text-slate-400 border border-dashed border-slate-300 rounded-lg">
                      وظیفه‌ای در این ستون نیست
                    </div>
                  ) : (
                    colTasks.map((act) => (
                      <div key={act.id} className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="mono-num font-semibold text-[#0F2942]">{act.activityCode}</span>
                          <span>{getLookupTitle(act.priorityId)}</span>
                        </div>
                        <p className="text-xs font-semibold text-slate-900 leading-relaxed">
                          {act.parentActivityId && (
                            <CornerDownLeft className="w-3 h-3 text-teal-600 inline ml-1" />
                          )}
                          {act.workDescription}
                        </p>
                        <div className="text-[11px] text-slate-500 flex flex-wrap gap-1.5">
                          <span>{getEmployeeName(act.employeeId)}</span>
                          <span>·</span>
                          <span>{getProjectTitle(act.projectId)}</span>
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                            <span>پیشرفت: {toPersianDigits(act.progressPercent)}٪</span>
                            <span>{toPersianDigits(act.pendingDays)} روز معطل</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${act.progressPercent}%`,
                                backgroundColor: st.color || '#0D9488',
                              }}
                            />
                          </div>
                        </div>
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                          <button
                            type="button"
                            disabled={colIdx === 0}
                            onClick={() => void moveStatus(act, -1)}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-[#0F2942] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowRight className="w-3 h-3" />
                            مرحله قبل
                          </button>
                          <button
                            type="button"
                            disabled={colIdx === statuses.length - 1}
                            onClick={() => void moveStatus(act, 1)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 disabled:opacity-30 cursor-pointer"
                          >
                            مرحله بعد
                            <ArrowLeft className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* GANTT CHART */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0F2942]">نمودار زمان‌بندی گانت (تقویم شمسی)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                رصد همزمان بازه شروع تا مهلت نتیجه، درصد پیشرفت و تفکیک زیر‌وظایف بر اساس افراد و واحدها
              </p>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {toPersianDigits(filtered.length)} وظیفه در بازه {toPersianDigits(ganttRange.totalDays)} روزه
            </span>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[820px]">
              {/* Timeline Header */}
              <div className="grid grid-cols-12 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <div className="col-span-4 py-3 px-4 border-l border-slate-200">وظیفه / مسئول</div>
                <div className="col-span-8 relative py-3 px-4">
                  <div className="relative h-4">
                    {ganttMarkers.map((m, i) => (
                      <span
                        key={i}
                        style={{ right: `${Math.min(m.offsetPct, 90)}%` }}
                        className="absolute top-0 tabular-nums whitespace-nowrap text-slate-500"
                      >
                        {m.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Gantt Rows */}
              <div className="divide-y divide-slate-100">
                {filtered.map((act) => {
                  const startOffset = Math.max(0, daysBetween(ganttRange.start, act.gregorianDate));
                  const endStr = act.completedDate || act.resultDueDate || act.actionDueDate || act.gregorianDate;
                  const durationDays = Math.max(2, daysBetween(act.gregorianDate, endStr) + 1);
                  const rightPct = Math.min(92, (startOffset / ganttRange.totalDays) * 100);
                  const widthPct = Math.min(100 - rightPct, Math.max(6, (durationDays / ganttRange.totalDays) * 100));
                  const closed = isStatusClosed(act.executionStatusId);
                  const overdue = !closed && act.actionDueDate && act.actionDueDate < todayGregorian();

                  return (
                    <div key={act.id} className="grid grid-cols-12 items-center hover:bg-slate-50/70">
                      <div className="col-span-4 py-3 px-4 border-l border-slate-100">
                        <div className="flex items-center gap-1.5 text-xs">
                          {act.parentActivityId && (
                            <CornerDownLeft className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          )}
                          <span className="mono-num font-semibold text-[#0F2942]">{act.activityCode}</span>
                          <span className="text-slate-800 truncate">{act.workDescription}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {getEmployeeName(act.employeeId)} · {getLookupTitle(act.internalUnitId)}
                        </div>
                      </div>

                      <div className="col-span-8 py-3 px-4 relative h-12 flex items-center">
                        <div className="w-full h-6 bg-slate-50 rounded relative overflow-hidden border border-slate-100">
                          <div
                            style={{ right: `${rightPct}%`, width: `${widthPct}%` }}
                            className={`absolute top-0.5 bottom-0.5 rounded flex items-center overflow-hidden ${
                              closed ? 'bg-emerald-600/20 border border-emerald-600/40' : overdue ? 'bg-red-600/15 border border-red-500/40' : 'bg-[#0F2942]/15 border border-[#0F2942]/30'
                            }`}
                            title={`${act.activityCode}: ${formatShamsiDisplay(act.gregorianDate)} تا ${formatShamsiDisplay(endStr)}`}
                          >
                            <div
                              style={{ width: `${act.progressPercent}%` }}
                              className={`h-full ${
                                closed ? 'bg-emerald-600' : overdue ? 'bg-red-600' : 'bg-[#0D9488]'
                              }`}
                            />
                            <span className="absolute right-2 text-[10px] font-semibold text-[#0F2942] bg-white/85 px-1 rounded tabular-nums">
                              {toPersianDigits(act.progressPercent)}٪
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
