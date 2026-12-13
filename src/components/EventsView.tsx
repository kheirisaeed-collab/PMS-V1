import React, { useState } from 'react';
import {
  CalendarCheck2,
  Plus,
  Users,
  Package,
  CheckSquare,
  BellRing,
  FileSpreadsheet,
  Printer,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatCompactRial, formatRial, formatShamsiDisplay, toPersianDigits, todayGregorian } from '../utils/jalali';
import { ShamsiDateInput } from './ShamsiDateInput';
import { exportHtmlReportAsPdf, exportRowsToExcel } from '../utils/exportUtils';

export const EventsView: React.FC = () => {
  const {
    events,
    employees,
    projects,
    getLookupList,
    getEmployeeName,
    saveEvent,
    hasPermission,
    showToast,
  } = useWorkspace();

  const canManageEvents = hasPermission('manage_events');

  const [selectedId, setSelectedId] = useState<string | null>(events[0]?.id || null);
  const [modalOpen, setModalOpen] = useState(false);

  // Create event form
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(todayGregorian());
  const [venue, setVenue] = useState('');
  const [budgetRial, setBudgetRial] = useState('1500000000');
  const [unitId, setUnitId] = useState('unit_4');
  const [projectId, setProjectId] = useState(projects[0]?.id || '');

  // Inline add staff / resource / checklist
  const [staffEmpId, setStaffEmpId] = useState(employees[0]?.id || 'emp_1');
  const [staffDuty, setStaffDuty] = useState('');

  const [resName, setResName] = useState('');
  const [resCat, setResCat] = useState('تدارکات');
  const [resEst, setResEst] = useState('');
  const [resAct, setResAct] = useState('');

  const [chkTitle, setChkTitle] = useState('');
  const [chkEmp, setChkEmp] = useState(employees[0]?.id || 'emp_1');
  const [chkDue, setChkDue] = useState(todayGregorian());

  const units = getLookupList('lkp_InternalUnits');
  const selectedEvent = events.find((e) => e.id === selectedId) || events[0] || null;

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('عنوان همایش یا رویداد الزامی است.', 'error');
      return;
    }
    await saveEvent({
      title: title.trim(),
      eventDate,
      venue,
      budgetRial: Number(budgetRial || 0),
      spentRial: 0,
      internalUnitId: unitId,
      projectId,
      status: 'planning',
      staffAssignments: [],
      resources: [],
      checklists: [],
    });
    setModalOpen(false);
    setTitle('');
    setVenue('');
  };

  const handleAddStaff = async () => {
    if (!selectedEvent || !staffDuty.trim()) return;
    await saveEvent({
      ...selectedEvent,
      staffAssignments: [
        ...selectedEvent.staffAssignments,
        { id: `es_${Date.now()}`, employeeId: staffEmpId, duty: staffDuty.trim() },
      ],
    });
    setStaffDuty('');
  };

  const handleAddResource = async () => {
    if (!selectedEvent || !resName.trim()) return;
    await saveEvent({
      ...selectedEvent,
      resources: [
        ...selectedEvent.resources,
        {
          id: `er_${Date.now()}`,
          name: resName.trim(),
          category: resCat,
          quantity: 1,
          estimatedCostRial: Number(resEst || 0),
          actualCostRial: Number(resAct || 0),
          status: Number(resAct || 0) > 0 ? 'procured' : 'planned',
        },
      ],
    });
    setResName('');
    setResEst('');
    setResAct('');
  };

  const handleAddChecklist = async () => {
    if (!selectedEvent || !chkTitle.trim()) return;
    await saveEvent({
      ...selectedEvent,
      checklists: [
        ...selectedEvent.checklists,
        {
          id: `ec_${Date.now()}`,
          title: chkTitle.trim(),
          assigneeEmployeeId: chkEmp,
          dueDate: chkDue,
          isDone: false,
          reminderActive: true,
        },
      ],
    });
    setChkTitle('');
  };

  const toggleChecklist = async (chkId: string) => {
    if (!selectedEvent) return;
    await saveEvent({
      ...selectedEvent,
      checklists: selectedEvent.checklists.map((c) =>
        c.id === chkId ? { ...c, isDone: !c.isDone, reminderActive: c.isDone ? c.reminderActive : false } : c
      ),
    });
  };

  const handleExportEventExcel = () => {
    if (!selectedEvent) return;
    const rows = [
      ...selectedEvent.resources.map((r) => ({
        بخش: 'منبع و مالی',
        عنوان: r.name,
        دسته‌بندی_یا_مسئول: r.category,
        برآورد_ریال: r.estimatedCostRial,
        هزینه_قطعی_ریال: r.actualCostRial,
        وضعیت: r.status,
      })),
      ...selectedEvent.checklists.map((c) => ({
        بخش: 'چک‌لیست اجرایی',
        عنوان: c.title,
        دسته‌بندی_یا_مسئول: getEmployeeName(c.assigneeEmployeeId),
        برآورد_ریال: 0,
        هزینه_قطعی_ریال: 0,
        وضعیت: c.isDone ? 'تکمیل‌شده' : c.reminderActive ? 'باز (یادآور فعال)' : 'باز',
      })),
      ...selectedEvent.staffAssignments.map((s) => ({
        بخش: 'عوامل اجرایی',
        عنوان: s.duty,
        دسته‌بندی_یا_مسئول: getEmployeeName(s.employeeId),
        برآورد_ریال: 0,
        هزینه_قطعی_ریال: 0,
        وضعیت: 'ابلاغ‌شده',
      })),
    ];
    exportRowsToExcel(rows, selectedEvent.eventCode, `Jaraqeh_Event_${selectedEvent.eventCode}`);
  };

  const handleExportEventPdf = () => {
    if (!selectedEvent) return;
    exportHtmlReportAsPdf(
      `گزارش جامع همایش: ${selectedEvent.title}`,
      `تاریخ برگزاری: ${formatShamsiDisplay(selectedEvent.eventDate)} · محل: ${selectedEvent.venue} · بودجه: ${formatCompactRial(selectedEvent.budgetRial)} · هزینه قطعی: ${formatCompactRial(selectedEvent.spentRial)}`,
      ['بخش', 'شرح آیتم / وظیفه', 'مسئول / دسته', 'مهلت / هزینه', 'وضعیت'],
      [
        ...selectedEvent.staffAssignments.map((s) => ['عوامل اجرایی', s.duty, getEmployeeName(s.employeeId), '—', 'فعال']),
        ...selectedEvent.resources.map((r) => [
          'منابع و مالی',
          r.name,
          r.category,
          `${formatRial(r.actualCostRial)} از ${formatRial(r.estimatedCostRial)}`,
          r.status,
        ]),
        ...selectedEvent.checklists.map((c) => [
          'چک‌لیست',
          c.title,
          getEmployeeName(c.assigneeEmployeeId),
          formatShamsiDisplay(c.dueDate),
          c.isDone ? 'انجام شده' : 'باز',
        ]),
      ]
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
            <CalendarCheck2 className="w-4 h-4 text-teal-700" />
            مدیریت همایش‌ها و ایونت‌ها (نفرات، منابع، مالی و چک‌لیست‌ها)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            برنامه‌ریزی کامل اجرایی و مالی، یادآور چک‌لیست‌های باز و خروجی استاندارد اکسل و PDF
          </p>
        </div>
        <div className="flex items-center gap-2">
          {selectedEvent && (
            <>
              <button
                type="button"
                onClick={handleExportEventExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
                خروجی اکسل همایش
              </button>
              <button
                type="button"
                onClick={handleExportEventPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0F2942] text-white rounded-lg hover:bg-[#173A5C] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                خروجی PDF همایش
              </button>
            </>
          )}
          {canManageEvents && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              تعریف همایش جدید
            </button>
          )}
        </div>
      </div>

      {/* Event Selector Tabs */}
      {events.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {events.map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => setSelectedId(ev.id)}
              className={`px-4 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                selectedEvent?.id === ev.id
                  ? 'bg-[#0F2942] text-white border-[#0F2942]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {ev.eventCode} · {ev.title}
            </button>
          ))}
        </div>
      )}

      {selectedEvent ? (
        <div className="space-y-5">
          {/* Event Financial & Readiness Summary */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <span className="text-xs text-slate-500">تاریخ و مکان برگزاری</span>
              <p className="text-sm font-bold text-[#0F2942] mt-1 tabular-nums">{formatShamsiDisplay(selectedEvent.eventDate)}</p>
              <p className="text-xs text-slate-500 mt-0.5">{selectedEvent.venue}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">بودجه مصوب</span>
              <p className="text-sm font-bold text-[#0F2942] mt-1 tabular-nums">{formatCompactRial(selectedEvent.budgetRial)}</p>
              <p className="text-xs text-slate-500 mt-0.5">برنامه مالی کل همایش</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">هزینه قطعی تا این لحظه</span>
              <p className="text-sm font-bold text-teal-700 mt-1 tabular-nums">{formatCompactRial(selectedEvent.spentRial)}</p>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                مانده بودجه: {formatCompactRial(Math.max(0, selectedEvent.budgetRial - selectedEvent.spentRial))}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">وضعیت چک‌لیست اجرایی</span>
              <p className="text-sm font-bold text-[#0F2942] mt-1 tabular-nums">
                {toPersianDigits(selectedEvent.checklists.filter((c) => c.isDone).length)} از{' '}
                {toPersianDigits(selectedEvent.checklists.length)} انجام‌شده
              </p>
              <p className="text-xs text-amber-700 mt-0.5 tabular-nums">
                {toPersianDigits(selectedEvent.checklists.filter((c) => !c.isDone && c.reminderActive).length)} یادآور باز فعال
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Staff Assignments */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-700" />
                نفرات و عوامل اجرایی ({toPersianDigits(selectedEvent.staffAssignments.length)})
              </h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {selectedEvent.staffAssignments.map((s) => (
                  <div key={s.id} className="p-3 flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0F2942]">{getEmployeeName(s.employeeId)}</span>
                    <span className="text-slate-600">{s.duty}</span>
                  </div>
                ))}
              </div>
              {canManageEvents && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <select value={staffEmpId} onChange={(e) => setStaffEmpId(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg">
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={staffDuty}
                    onChange={(e) => setStaffDuty(e.target.value)}
                    placeholder="مسئولیت اجرایی..."
                    className="px-3 py-2 border border-slate-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddStaff()}
                    className="px-3 py-2 bg-[#0F2942] text-white rounded-lg hover:bg-[#173A5C] cursor-pointer"
                  >
                    افزودن نفر
                  </button>
                </div>
              )}
            </div>

            {/* Checklists & Reminders */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-teal-700" />
                چک‌لیست اجرایی و یادآور موارد باز
              </h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {selectedEvent.checklists.map((chk) => (
                  <label key={chk.id} className="p-3 flex items-center justify-between gap-3 text-xs cursor-pointer hover:bg-slate-50">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={chk.isDone}
                        onChange={() => void toggleChecklist(chk.id)}
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      <div>
                        <span className={chk.isDone ? 'line-through text-slate-400' : 'font-medium text-slate-900'}>
                          {chk.title}
                        </span>
                        <div className="text-[11px] text-slate-500">
                          {getEmployeeName(chk.assigneeEmployeeId)} · مهلت {formatShamsiDisplay(chk.dueDate)}
                        </div>
                      </div>
                    </div>
                    {!chk.isDone && chk.reminderActive && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 shrink-0">
                        <BellRing className="w-3.5 h-3.5" />
                        یادآور فعال
                      </span>
                    )}
                  </label>
                ))}
              </div>
              {canManageEvents && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <input
                    type="text"
                    value={chkTitle}
                    onChange={(e) => setChkTitle(e.target.value)}
                    placeholder="آیتم جدید چک‌لیست..."
                    className="sm:col-span-2 px-3 py-2 border border-slate-200 rounded-lg"
                  />
                  <select value={chkEmp} onChange={(e) => setChkEmp(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg">
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-1.5">
                    <ShamsiDateInput value={chkDue} onChange={setChkDue} className="flex-1" />
                    <button
                      type="button"
                      onClick={() => void handleAddChecklist()}
                      className="px-3 py-2 bg-[#0D9488] text-white rounded-lg hover:bg-[#0F766E] whitespace-nowrap cursor-pointer"
                    >
                      افزودن
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Resources & Financial Plan Table */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
              <Package className="w-4 h-4 text-teal-700" />
              منابع، تجهیزات و برنامه‌ریزی مالی همایش
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="py-2.5 px-3 text-right">عنوان منبع / هزینه</th>
                    <th className="py-2.5 px-3 text-right">دسته‌بندی</th>
                    <th className="py-2.5 px-3 text-right">برآورد اولیه (ریال)</th>
                    <th className="py-2.5 px-3 text-right">هزینه قطعی (ریال)</th>
                    <th className="py-2.5 px-3 text-right">وضعیت تامین</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedEvent.resources.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{r.name}</td>
                      <td className="py-2.5 px-3 text-slate-600">{r.category}</td>
                      <td className="py-2.5 px-3 tabular-nums">{formatRial(r.estimatedCostRial)}</td>
                      <td className="py-2.5 px-3 tabular-nums text-teal-700 font-semibold">{formatRial(r.actualCostRial)}</td>
                      <td className="py-2.5 px-3">
                        {r.status === 'ready' ? 'تامین و آماده' : r.status === 'procured' ? 'در حال تامین' : 'برنامه‌ریزی'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {canManageEvents && (
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs pt-2 border-t border-slate-100">
                <input
                  type="text"
                  value={resName}
                  onChange={(e) => setResName(e.target.value)}
                  placeholder="عنوان منبع یا قلم هزینه..."
                  className="sm:col-span-2 px-3 py-2 border border-slate-200 rounded-lg"
                />
                <input
                  type="number"
                  value={resEst}
                  onChange={(e) => setResEst(e.target.value)}
                  placeholder="برآورد (ریال)"
                  className="px-3 py-2 border border-slate-200 rounded-lg mono-num"
                />
                <input
                  type="number"
                  value={resAct}
                  onChange={(e) => setResAct(e.target.value)}
                  placeholder="قطعی (ریال)"
                  className="px-3 py-2 border border-slate-200 rounded-lg mono-num"
                />
                <button
                  type="button"
                  onClick={() => void handleAddResource()}
                  className="px-3 py-2 bg-[#0F2942] text-white rounded-lg hover:bg-[#173A5C] cursor-pointer"
                >
                  ثبت قلم مالی/منبع
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
          هنوز همایشی ثبت نشده است.
        </div>
      )}

      {/* Create Event Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setModalOpen(false)}>
          <form onSubmit={handleCreateEvent} onClick={(e) => e.stopPropagation()} className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F2942]">تعریف همایش / ایونت جدید</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">عنوان همایش / رویداد *</label>
                <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <ShamsiDateInput label="تاریخ برگزاری (شمسی)" value={eventDate} onChange={setEventDate} />
                <div>
                  <label className="block font-medium text-slate-600 mb-1">بودجه کل (ریال)</label>
                  <input type="number" value={budgetRial} onChange={(e) => setBudgetRial(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">محل برگزاری</label>
                <input type="text" value={venue} onChange={(e) => setVenue(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">واحد متولی</label>
                  <select value={unitId} onChange={(e) => setUnitId(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">پروژه مرتبط</label>
                  <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs text-slate-600 cursor-pointer">
                انصراف
              </button>
              <button type="submit" className="px-5 py-2 text-xs font-medium bg-[#0D9488] text-white rounded-lg hover:bg-[#0F766E] cursor-pointer">
                ایجاد همایش
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
