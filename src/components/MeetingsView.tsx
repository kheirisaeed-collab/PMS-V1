import React, { useState } from 'react';
import { CalendarDays, Plus, ArrowLeftCircle, CheckCircle2, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatShamsiDisplay, toPersianDigits, todayGregorian } from '../utils/jalali';
import { ShamsiDateInput } from './ShamsiDateInput';

export const MeetingsView: React.FC = () => {
  const {
    meetings,
    projects,
    employees,
    getLookupList,
    getEmployeeName,
    getProjectTitle,
    saveMeeting,
    convertMeetingItemToTask,
    getDelegatableEmployees,
    hasPermission,
    showToast,
  } = useWorkspace();

  const canManageMeetings = hasPermission('manage_meetings');
  const canDelegate = hasPermission('delegate_tasks');
  const delegatableEmployees = getDelegatableEmployees();

  const [selectedId, setSelectedId] = useState<string | null>(meetings[0]?.id || null);
  const [modalOpen, setModalOpen] = useState(false);

  // New Meeting Form
  const [title, setTitle] = useState('');
  const [gDate, setGDate] = useState(todayGregorian());
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:30');
  const [location, setLocation] = useState('سالن جلسات مرکزی');
  const [projectId, setProjectId] = useState(projects[0]?.id || '');
  const [unitId, setUnitId] = useState('unit_2');
  const [minutesSummary, setMinutesSummary] = useState('');

  // New Action Item (مصوبه) inside selected meeting
  const [itemTitle, setItemTitle] = useState('');
  const [itemAssignee, setItemAssignee] = useState(delegatableEmployees[0]?.id || employees[0]?.id || 'emp_1');
  const [itemDue, setItemDue] = useState(todayGregorian());

  const units = getLookupList('lkp_InternalUnits');
  const selectedMeeting = meetings.find((m) => m.id === selectedId) || meetings[0] || null;

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('عنوان جلسه الزامی است.', 'error');
      return;
    }
    await saveMeeting({
      title: title.trim(),
      gregorianDate: gDate,
      startTime,
      endTime,
      location,
      projectId,
      internalUnitId: unitId,
      minutesSummary,
      status: 'scheduled',
      actionItems: [],
    });
    setModalOpen(false);
    setTitle('');
    setMinutesSummary('');
  };

  const handleAddActionItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMeeting || !itemTitle.trim()) return;
    const nextItem = {
      id: `mi_${Date.now()}`,
      title: itemTitle.trim(),
      assigneeEmployeeId: itemAssignee,
      dueDate: itemDue,
      convertedActivityId: '',
      convertedActivityCode: '',
      isConverted: false,
    };
    await saveMeeting({
      ...selectedMeeting,
      actionItems: [...selectedMeeting.actionItems, nextItem],
    });
    setItemTitle('');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-teal-700" />
            برنامه‌ریزی جلسات، ثبت صورتجلسات و تبدیل مصوبات به وظایف
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            هر بند صورتجلسه با یک کلیک به وظیفه رسمی تبدیل شده و متناسب با سلسله‌مراتب سازمانی ارجاع می‌شود.
          </p>
        </div>
        {canManageMeetings && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            ثبت و برنامه‌ریزی جلسه جدید
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Meetings List */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
          {meetings.map((mtg) => (
            <div
              key={mtg.id}
              onClick={() => setSelectedId(mtg.id)}
              className={`p-4 cursor-pointer transition-colors ${
                selectedMeeting?.id === mtg.id ? 'bg-teal-50/50' : 'hover:bg-slate-50/80'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="mono-num font-bold text-[#0F2942]">{mtg.meetingCode}</span>
                <span className="tabular-nums text-slate-500">
                  {formatShamsiDisplay(mtg.gregorianDate)} · {toPersianDigits(mtg.startTime)}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-900 mt-1">{mtg.title}</p>
              <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                <span>{mtg.location}</span>
                <span className="tabular-nums">{toPersianDigits(mtg.actionItems.length)} مصوبه</span>
              </div>
            </div>
          ))}
        </div>

        {/* Meeting Minutes & Action Items Converter */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {selectedMeeting ? (
            <>
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="mono-num font-bold text-[#0F2942]">{selectedMeeting.meetingCode}</span>
                    <span>·</span>
                    <span>{formatShamsiDisplay(selectedMeeting.gregorianDate)}</span>
                    <span>·</span>
                    <span>{toPersianDigits(selectedMeeting.startTime)} تا {toPersianDigits(selectedMeeting.endTime)}</span>
                  </div>
                  <h3 className="text-base font-bold text-[#0F2942]">{selectedMeeting.title}</h3>
                  <p className="text-xs text-slate-500">
                    مکان: {selectedMeeting.location} · پروژه: {getProjectTitle(selectedMeeting.projectId)}
                  </p>
                </div>
                <select
                  disabled={!canManageMeetings}
                  value={selectedMeeting.status}
                  onChange={(e) =>
                    void saveMeeting({
                      ...selectedMeeting,
                      status: e.target.value as 'scheduled' | 'completed' | 'cancelled',
                    })
                  }
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
                >
                  <option value="scheduled">برنامه‌ریزی‌شده</option>
                  <option value="completed">برگزار شده</option>
                  <option value="cancelled">لغو شده</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-[#0F2942]">خلاصه صورتجلسه و مذاکرات</h4>
                <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                  {selectedMeeting.minutesSummary || 'هنوز متن صورتجلسه ثبت نشده است.'}
                </p>
              </div>

              {/* Action Items List */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-[#0F2942]">
                  مصوبات جلسه و تبدیل مستقیم به وظیفه ({toPersianDigits(selectedMeeting.actionItems.length)})
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {selectedMeeting.actionItems.length === 0 ? (
                    <p className="p-4 text-xs text-slate-400 text-center">مصوبه‌ای برای این جلسه ثبت نشده است.</p>
                  ) : (
                    selectedMeeting.actionItems.map((it) => (
                      <div key={it.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-medium text-slate-900">{it.title}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            مسئول: {getEmployeeName(it.assigneeEmployeeId)} · مهلت: {formatShamsiDisplay(it.dueDate)}
                          </p>
                        </div>
                        {it.isConverted ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold whitespace-nowrap">
                            <CheckCircle2 className="w-4 h-4" />
                            تبدیل به وظیفه {it.convertedActivityCode}
                          </span>
                        ) : canDelegate ? (
                          <button
                            type="button"
                            onClick={() => void convertMeetingItemToTask(selectedMeeting.id, it.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F2942] hover:bg-[#173A5C] text-white rounded-lg whitespace-nowrap cursor-pointer"
                          >
                            <ArrowLeftCircle className="w-3.5 h-3.5" />
                            تبدیل به وظیفه و ارجاع
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">در انتظار ارجاع</span>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Add Action Item Form */}
                {canManageMeetings && (
                  <form onSubmit={handleAddActionItem} className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs">
                    <p className="font-bold text-[#0F2942]">افزودن بند مصوبه جدید به صورتجلسه</p>
                    <input
                      type="text"
                      required
                      value={itemTitle}
                      onChange={(e) => setItemTitle(e.target.value)}
                      placeholder="شرح مصوبه اجرایی..."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={itemAssignee}
                        onChange={(e) => setItemAssignee(e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-200 rounded-lg"
                      >
                        {(delegatableEmployees.length > 0 ? delegatableEmployees : employees).map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.fullName}
                          </option>
                        ))}
                      </select>
                      <ShamsiDateInput value={itemDue} onChange={setItemDue} />
                      <button
                        type="submit"
                        className="px-3 py-2 font-medium bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-lg cursor-pointer"
                      >
                        ثبت مصوبه
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-500 text-center py-10">جلسه‌ای انتخاب نشده است.</p>
          )}
        </div>
      </div>

      {/* Create Meeting Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setModalOpen(false)}>
          <form
            onSubmit={handleCreateMeeting}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F2942]">برنامه‌ریزی و ثبت جلسه جدید</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">عنوان جلسه *</label>
                <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <ShamsiDateInput label="تاریخ جلسه (شمسی)" value={gDate} onChange={setGDate} />
                <div>
                  <label className="block font-medium text-slate-600 mb-1">مکان / لینک جلسه</label>
                  <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">ساعت شروع</label>
                  <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num" />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">ساعت پایان</label>
                  <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num" />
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
                <div>
                  <label className="block font-medium text-slate-600 mb-1">واحد برگزارکننده</label>
                  <select value={unitId} onChange={(e) => setUnitId(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">دستور جلسه / خلاصه صورتجلسه</label>
                <textarea rows={3} value={minutesSummary} onChange={(e) => setMinutesSummary(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs text-slate-600 cursor-pointer">
                انصراف
              </button>
              <button type="submit" className="px-5 py-2 text-xs font-medium bg-[#0D9488] text-white rounded-lg hover:bg-[#0F766E] cursor-pointer">
                ذخیره جلسه
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
