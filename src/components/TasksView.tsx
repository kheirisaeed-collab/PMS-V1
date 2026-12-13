import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Paperclip,
  GitBranch,
  Send,
  FileText,
  Upload,
  FileSpreadsheet,
  Printer,
  Trash2,
  X,
  CornerDownLeft,
  Edit3,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { DELEGATION_RANK_LABELS, type Activity } from '../types/models';
import {
  computeDuration,
  formatShamsiDisplay,
  gregorianToShamsi,
  toPersianDigits,
  todayGregorian,
  todayShamsi,
} from '../utils/jalali';
import { ShamsiDateInput } from './ShamsiDateInput';
import { exportHtmlReportAsPdf, exportRowsToExcel, parseExcelFile } from '../utils/exportUtils';

export const TasksView: React.FC = () => {
  const {
    activities,
    employees,
    projects,
    contracts,
    importBatches,
    profile,
    getLookupList,
    getLookupTitle,
    getEmployeeName,
    getProjectTitle,
    isStatusClosed,
    saveActivity,
    deleteActivity,
    importActivitiesFromExcel,
    hasPermission,
    effectiveDelegationRank,
    getDelegatableEmployees,
    showToast,
  } = useWorkspace();

  const canManageTasks = hasPermission('manage_tasks');
  const canDelegateTasks = hasPermission('delegate_tasks');
  const delegatableEmployees = useMemo(() => getDelegatableEmployees(), [getDelegatableEmployees]);

  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [showBatches, setShowBatches] = useState(false);

  // Selected task for detail drawer (subtasks, attachments, delegations, progress reports)
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedTask = useMemo(
    () => activities.find((a) => a.id === selectedId) || null,
    [activities, selectedId]
  );

  // Create/Edit Activity Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [formState, setFormState] = useState<Partial<Activity>>({});

  // Detail sub-forms
  const [delegateTo, setDelegateTo] = useState('');
  const [delegateNote, setDelegateNote] = useState('');
  const [reportText, setReportText] = useState('');
  const [reportPercent, setReportPercent] = useState(50);

  const excelInputRef = useRef<HTMLInputElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);

  const institutions = getLookupList('lkp_Institutions');
  const priorities = getLookupList('lkp_Priorities');
  const mainGroups = getLookupList('lkp_MainGroups');
  const allCategories = getLookupList('lkp_Categories');
  const programTitles = getLookupList('lkp_ProgramTitles');
  const activityTypes = getLookupList('lkp_ActivityTypes');
  const platforms = getLookupList('lkp_Platforms');
  const stakeholders = getLookupList('lkp_Stakeholders');
  const units = getLookupList('lkp_InternalUnits');
  const commMethods = getLookupList('lkp_CommMethods');
  const statuses = getLookupList('lkp_ExecutionStatuses');

  const filteredCategories = useMemo(
    () =>
      formState.mainGroupId
        ? allCategories.filter((c) => !c.mainGroupId || c.mainGroupId === formState.mainGroupId)
        : allCategories,
    [allCategories, formState.mainGroupId]
  );

  const filtered = useMemo(() => {
    return activities.filter((a) => {
      if (unitFilter !== 'all' && a.internalUnitId !== unitFilter) return false;
      if (statusFilter !== 'all' && a.executionStatusId !== statusFilter) return false;
      if (projectFilter !== 'all' && a.projectId !== projectFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          a.activityCode.toLowerCase().includes(q) ||
          a.workDescription.toLowerCase().includes(q) ||
          getEmployeeName(a.employeeId).toLowerCase().includes(q) ||
          getProjectTitle(a.projectId).toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [activities, unitFilter, statusFilter, projectFilter, search, getEmployeeName, getProjectTitle]);

  const rootTasks = useMemo(
    () => filtered.filter((a) => !a.parentActivityId || !filtered.some((p) => p.id === a.parentActivityId)),
    [filtered]
  );

  const getSubtasks = (parentId: string) => activities.filter((a) => a.parentActivityId === parentId);

  const openCreateModal = (parentTask?: Activity) => {
    setEditingId(undefined);
    setFormState({
      parentActivityId: parentTask ? parentTask.id : '',
      gregorianDate: todayGregorian(),
      actionDueDate: todayGregorian(),
      resultDueDate: todayGregorian(),
      completedDate: '',
      startTime: '08:30',
      endTime: '12:30',
      workDescription: '',
      notes: '',
      employeeId:
        delegatableEmployees[0]?.id || profile?.employeeId || employees[0]?.id || 'emp_1',
      delegatorEmployeeId: profile?.employeeId || employees[0]?.id || 'emp_1',
      delegationLevel: parentTask ? parentTask.delegationLevel + 1 : 1,
      contractId: parentTask?.contractId || contracts[0]?.id || '',
      projectId: parentTask?.projectId || projects[0]?.id || '',
      institutionId: parentTask?.institutionId || institutions[0]?.id || '',
      priorityId: priorities[1]?.id || priorities[0]?.id || '',
      mainGroupId: mainGroups[0]?.id || '',
      categoryId: allCategories[0]?.id || '',
      programTitleId: programTitles[0]?.id || '',
      activityTypeId: activityTypes[0]?.id || '',
      platformId: platforms[0]?.id || '',
      stakeholderId: stakeholders[0]?.id || '',
      internalUnitId: parentTask?.internalUnitId || units[0]?.id || '',
      commMethodId: commMethods[0]?.id || '',
      executionStatusId: statuses[0]?.id || 'st_open',
      progressPercent: 0,
    });
    setFormOpen(true);
  };

  const openEditModal = (act: Activity) => {
    setEditingId(act.id);
    setFormState({ ...act });
    setFormOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.workDescription?.trim()) {
      showToast('وارد کردن شرح فعالیت الزامی است.', 'error');
      return;
    }
    await saveActivity({ ...formState, id: editingId });
    setFormOpen(false);
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseExcelFile(file);
      if (rows.length === 0) {
        showToast('فایل اکسل خالی است.', 'error');
        return;
      }
      await importActivitiesFromExcel(file.name, rows);
    } catch {
      showToast('خواندن فایل اکسل با خطا مواجه شد.', 'error');
    } finally {
      if (excelInputRef.current) excelInputRef.current.value = '';
    }
  };

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedTask) return;
    const newAtt = {
      id: `att_${Date.now()}`,
      fileName: file.name,
      fileType: file.type || 'application/octet-stream',
      sizeKb: Math.max(1, Math.round(file.size / 1024)),
      uploadedAtShamsi: todayShamsi(),
      uploadedByName: profile?.displayName || 'کاربر سامانه',
    };
    await saveActivity({
      ...selectedTask,
      attachments: [newAtt, ...selectedTask.attachments],
    });
    if (attachInputRef.current) attachInputRef.current.value = '';
  };

  const handleDelegateTask = async () => {
    if (!selectedTask || !delegateTo) return;
    const nextLevel = selectedTask.delegationLevel + 1;
    const newEntry = {
      id: `del_${Date.now()}`,
      fromEmployeeId: selectedTask.employeeId,
      toEmployeeId: delegateTo,
      level: nextLevel,
      note: delegateNote.trim() || 'ارجاع سطح بعدی جهت پیگیری و اجرا',
      dateShamsi: todayShamsi(),
    };
    await saveActivity({
      ...selectedTask,
      delegatorEmployeeId: selectedTask.employeeId,
      employeeId: delegateTo,
      delegationLevel: nextLevel,
      delegationHistory: [newEntry, ...selectedTask.delegationHistory],
    });
    setDelegateTo('');
    setDelegateNote('');
  };

  const handleAddProgressReport = async () => {
    if (!selectedTask || !reportText.trim()) return;
    const newReport = {
      id: `rep_${Date.now()}`,
      authorEmployeeId: profile?.employeeId || selectedTask.employeeId,
      dateShamsi: todayShamsi(),
      progressPercent: reportPercent,
      summary: reportText.trim(),
    };
    await saveActivity({
      ...selectedTask,
      progressPercent: reportPercent,
      progressReports: [newReport, ...selectedTask.progressReports],
    });
    setReportText('');
  };

  const handleExportExcel = () => {
    const rows = filtered.map((a) => ({
      ActivityCode: a.activityCode,
      SourceRecordUUID: a.sourceRecordUuid,
      GregorianDate: a.gregorianDate,
      ShamsiDate: a.shamsiDate,
      WorkDescription: a.workDescription,
      StartTime: a.startTime,
      EndTime: a.endTime,
      DurationFormatted: a.durationFormatted,
      DurationHours: a.durationHours,
      PendingDays: a.pendingDays,
      Employee: getEmployeeName(a.employeeId),
      InternalUnit: getLookupTitle(a.internalUnitId),
      Project: getProjectTitle(a.projectId),
      ExecutionStatus: getLookupTitle(a.executionStatusId),
      ProgressPercent: a.progressPercent,
    }));
    exportRowsToExcel(rows, 'فهرست_وظایف', 'Jaraqeh_Activities');
  };

  const handleExportPdf = () => {
    exportHtmlReportAsPdf(
      'فهرست جامع وظایف، زیر‌وظایف و ارجاعات سامانه مدیریت جرقه',
      `تعداد کل: ${toPersianDigits(filtered.length)} رکورد`,
      ['کد', 'تاریخ شمسی', 'شرح وظیفه', 'مسئول', 'واحد', 'مدت', 'معطلی', 'پیشرفت', 'وضعیت'],
      filtered.map((a) => [
        a.activityCode,
        formatShamsiDisplay(a.gregorianDate),
        a.workDescription,
        getEmployeeName(a.employeeId),
        getLookupTitle(a.internalUnitId),
        toPersianDigits(a.durationFormatted),
        `${toPersianDigits(a.pendingDays)} روز`,
        `${toPersianDigits(a.progressPercent)}٪`,
        getLookupTitle(a.executionStatusId),
      ])
    );
  };

  const previewDuration = computeDuration(formState.startTime, formState.endTime);

  const renderTaskRow = (act: Activity, depth = 0): React.ReactNode => {
    const subs = getSubtasks(act.id);
    const closed = isStatusClosed(act.executionStatusId);
    return (
      <React.Fragment key={act.id}>
        <tr
          onClick={() => {
            setSelectedId(act.id);
            setReportPercent(act.progressPercent);
          }}
          className={`hover:bg-slate-50/90 cursor-pointer transition-colors ${
            selectedId === act.id ? 'bg-teal-50/50' : ''
          }`}
        >
          <td className="py-2.5 px-4 mono-num font-semibold text-[#0F2942] whitespace-nowrap">
            <div className="flex items-center gap-1.5" style={{ paddingRight: `${depth * 18}px` }}>
              {depth > 0 && <CornerDownLeft className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
              <span>{act.activityCode}</span>
            </div>
          </td>
          <td className="py-2.5 px-4">
            <div className="font-medium text-slate-900">{act.workDescription}</div>
            <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
              <span>{getProjectTitle(act.projectId)}</span>
              <span>·</span>
              <span>سطح ارجاع {toPersianDigits(act.delegationLevel)}</span>
              {subs.length > 0 && (
                <>
                  <span>·</span>
                  <span className="text-teal-700 font-medium">{toPersianDigits(subs.length)} زیر‌وظیفه</span>
                </>
              )}
              {act.attachments.length > 0 && (
                <>
                  <span>·</span>
                  <span>{toPersianDigits(act.attachments.length)} پیوست</span>
                </>
              )}
            </div>
          </td>
          <td className="py-2.5 px-4">
            <div className="text-slate-800">{getEmployeeName(act.employeeId)}</div>
            <div className="text-[11px] text-slate-500">{getLookupTitle(act.internalUnitId)}</div>
          </td>
          <td className="py-2.5 px-4 tabular-nums whitespace-nowrap">
            <div className="text-slate-800">{formatShamsiDisplay(act.gregorianDate)}</div>
            <div className="text-[11px] text-slate-500">مهلت: {formatShamsiDisplay(act.actionDueDate)}</div>
          </td>
          <td className="py-2.5 px-4 mono-num whitespace-nowrap text-slate-700">
            {toPersianDigits(act.durationFormatted)}
            <span className="text-[11px] text-slate-400 mr-1">({toPersianDigits(act.durationHours)} س)</span>
          </td>
          <td className="py-2.5 px-4 tabular-nums whitespace-nowrap">
            <span className={closed ? 'text-slate-400' : act.pendingDays > 7 ? 'text-red-700 font-semibold' : 'text-slate-700'}>
              {toPersianDigits(act.pendingDays)} روز
            </span>
          </td>
          <td className="py-2.5 px-4 whitespace-nowrap">
            <div className="flex items-center gap-2">
              <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-600 rounded-full"
                  style={{ width: `${act.progressPercent}%` }}
                />
              </div>
              <span className="tabular-nums text-slate-700">{toPersianDigits(act.progressPercent)}٪</span>
            </div>
          </td>
          <td className="py-2.5 px-4 whitespace-nowrap">
            <span className={`font-medium ${closed ? 'text-emerald-700' : 'text-[#0F2942]'}`}>
              {getLookupTitle(act.executionStatusId)}
            </span>
          </td>
          <td className="py-2.5 px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
            {canManageTasks ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openCreateModal(act)}
                  title="افزودن زیر‌وظیفه"
                  className="p-1.5 text-slate-500 hover:text-teal-700 rounded hover:bg-slate-100 cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(act)}
                  title="ویرایش"
                  className="p-1.5 text-slate-500 hover:text-[#0F2942] rounded hover:bg-slate-100 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void deleteActivity(act.id)}
                  title="حذف"
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <span className="text-[11px] text-slate-400">مشاهده</span>
            )}
          </td>
        </tr>
        {subs.map((sub) => renderTaskRow(sub, depth + 1))}
      </React.Fragment>
    );
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجوی کد، شرح وظیفه، کارمند یا پروژه..."
              className="w-full pr-9 pl-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-600"
            />
          </div>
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">همه وضعیت‌ها</option>
            {statuses.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleExcelUpload}
            className="hidden"
          />
          {canManageTasks && (
            <>
              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-teal-700" />
                ایمپورت اکسل
              </button>
              <button
                type="button"
                onClick={() => setShowBatches((prev) => !prev)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                سوابق ایمپورت ({toPersianDigits(importBatches.length)})
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
            اکسل
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#0F2942]" />
            PDF
          </button>
          {canManageTasks && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              ثبت وظیفه جدید
            </button>
          )}
        </div>
      </div>

      {/* Import Batches Log Panel */}
      {showBatches && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#0F2942]">سوابق فایل‌های ایمپورت‌شده</h3>
            <button type="button" onClick={() => setShowBatches(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-2 px-3 text-right">نام فایل</th>
                  <th className="py-2 px-3 text-right">ارسال‌کننده (کد پرسنلی)</th>
                  <th className="py-2 px-3 text-right">تاریخ ایمپورت</th>
                  <th className="py-2 px-3 text-right">رکورد جدید</th>
                  <th className="py-2 px-3 text-right">رکورد تکراری (UUID)</th>
                  <th className="py-2 px-3 text-right">توضیحات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {importBatches.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 px-3 mono-num text-slate-800">{b.fileName}</td>
                    <td className="py-2 px-3">
                      {b.uploaderName} ({toPersianDigits(b.uploaderPersonnelCode)})
                    </td>
                    <td className="py-2 px-3 tabular-nums">{formatShamsiDisplay(b.importedAt)}</td>
                    <td className="py-2 px-3 tabular-nums text-emerald-700 font-semibold">{toPersianDigits(b.newRecordsCount)}</td>
                    <td className="py-2 px-3 tabular-nums text-amber-700">{toPersianDigits(b.duplicateRecordsCount)}</td>
                    <td className="py-2 px-3 text-slate-500">{b.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Main Activities Hierarchy Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th className="py-3 px-4 text-right font-semibold">کد وظیفه</th>
                <th className="py-3 px-4 text-right font-semibold">شرح وظیفه / زیر‌وظایف</th>
                <th className="py-3 px-4 text-right font-semibold">مسئول / واحد</th>
                <th className="py-3 px-4 text-right font-semibold">تاریخ / مهلت شمسی</th>
                <th className="py-3 px-4 text-right font-semibold">مدت</th>
                <th className="py-3 px-4 text-right font-semibold">روز معطل</th>
                <th className="py-3 px-4 text-right font-semibold">پیشرفت</th>
                <th className="py-3 px-4 text-right font-semibold">وضعیت اجرا</th>
                <th className="py-3 px-4 text-right font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rootTasks.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">
                    هیچ وظیفه‌ای با این فیلتر یافت نشد. برای شروع دکمه «ثبت وظیفه جدید» را بزنید.
                  </td>
                </tr>
              ) : (
                rootTasks.map((act) => renderTaskRow(act, 0))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Task Detail Drawer: Subtasks, Delegation Trail, Attachments & Per-Task Reports */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end" onClick={() => setSelectedId(null)}>
          <div
            className="w-full max-w-2xl bg-white h-full border-r border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="mono-num font-bold text-[#0F2942]">{selectedTask.activityCode}</span>
                  <span>·</span>
                  <span>{formatShamsiDisplay(selectedTask.gregorianDate)}</span>
                  <span>·</span>
                  <span>سطح ارجاع {toPersianDigits(selectedTask.delegationLevel)}</span>
                </div>
                <h3 className="text-base font-bold text-[#0F2942]">{selectedTask.workDescription}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Metadata Grid (13 FKs summary) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <div>
                  <span className="text-slate-500 block">پروژه</span>
                  <span className="font-medium text-slate-900">{getProjectTitle(selectedTask.projectId)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">مسئول فعلی</span>
                  <span className="font-medium text-slate-900">{getEmployeeName(selectedTask.employeeId)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">واحد داخلی</span>
                  <span className="font-medium text-slate-900">{getLookupTitle(selectedTask.internalUnitId)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">موسسه / ذی‌نفع</span>
                  <span className="font-medium text-slate-900">
                    {getLookupTitle(selectedTask.institutionId)} · {getLookupTitle(selectedTask.stakeholderId)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">گروه / دسته‌بندی</span>
                  <span className="font-medium text-slate-900">
                    {getLookupTitle(selectedTask.mainGroupId)} / {getLookupTitle(selectedTask.categoryId)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">مدت و معطلی</span>
                  <span className="font-medium text-slate-900 tabular-nums">
                    {toPersianDigits(selectedTask.durationFormatted)} · {toPersianDigits(selectedTask.pendingDays)} روز معطل
                  </span>
                </div>
              </div>

              {/* Subtasks Section */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#0F2942] flex items-center gap-1.5">
                    <GitBranch className="w-4 h-4 text-teal-600" />
                    زیر‌وظایف متصل ({toPersianDigits(getSubtasks(selectedTask.id).length)})
                  </h4>
                  {canManageTasks && (
                    <button
                      type="button"
                      onClick={() => openCreateModal(selectedTask)}
                      className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                    >
                      + ایجاد زیر‌وظیفه جدید
                    </button>
                  )}
                </div>
                {getSubtasks(selectedTask.id).length === 0 ? (
                  <p className="text-xs text-slate-400">زیر‌وظیفه‌ای برای این کار ثبت نشده است.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {getSubtasks(selectedTask.id).map((sub) => (
                      <div key={sub.id} className="p-3 flex items-center justify-between text-xs">
                        <div>
                          <span className="mono-num font-semibold text-[#0F2942] ml-2">{sub.activityCode}</span>
                          <span className="text-slate-800">{sub.workDescription}</span>
                        </div>
                        <span className="text-slate-500 tabular-nums">{toPersianDigits(sub.progressPercent)}٪</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Level-to-Level Delegation Section */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[#0F2942] flex items-center gap-1.5">
                    <Send className="w-4 h-4 text-teal-600" />
                    ارجاع سطح‌به‌سطح وظیفه
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    سطح مجاز شما: {DELEGATION_RANK_LABELS[effectiveDelegationRank] || ''}
                  </span>
                </div>
                {canDelegateTasks && delegatableEmployees.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={delegateTo}
                      onChange={(e) => setDelegateTo(e.target.value)}
                      className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="">انتخاب کارمند مجاز...</option>
                      {delegatableEmployees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.fullName} ({getLookupTitle(e.internalUnitId)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={delegateNote}
                      onChange={(e) => setDelegateNote(e.target.value)}
                      placeholder="دستور یا یادداشت ارجاع..."
                      className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={!delegateTo}
                      onClick={handleDelegateTask}
                      className="px-3 py-2 text-xs font-medium bg-[#0F2942] text-white rounded-lg hover:bg-[#173A5C] disabled:opacity-40 cursor-pointer"
                    >
                      ثبت ارجاع به سطح {toPersianDigits(selectedTask.delegationLevel + 1)}
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                    مطابق سطح دسترسی و سلسله‌مراتب سازمانی، مجوز ارجاع به سطوح دیگر برای حساب شما فعال نیست.
                  </p>
                )}
                <div className="space-y-2">
                  {selectedTask.delegationHistory.map((h) => (
                    <div key={h.id} className="text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-[#0F2942]">سطح {toPersianDigits(h.level)}:</span>{' '}
                        <span>{getEmployeeName(h.fromEmployeeId)}</span> ←{' '}
                        <span className="font-medium text-teal-800">{getEmployeeName(h.toEmployeeId)}</span>
                        <p className="text-[11px] text-slate-500 mt-0.5">{h.note}</p>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">{formatShamsiDisplay(h.dateShamsi)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Attachments Section */}
              <div className="space-y-2.5 pt-4 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#0F2942] flex items-center gap-1.5">
                    <Paperclip className="w-4 h-4 text-teal-600" />
                    فایل‌های پیوست وظیفه ({toPersianDigits(selectedTask.attachments.length)})
                  </h4>
                  <input ref={attachInputRef} type="file" onChange={handleAttachFile} className="hidden" />
                  <button
                    type="button"
                    onClick={() => attachInputRef.current?.click()}
                    className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                  >
                    + افزودن پیوست
                  </button>
                </div>
                {selectedTask.attachments.length === 0 ? (
                  <p className="text-xs text-slate-400">فایلی به این وظیفه پیوست نشده است.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {selectedTask.attachments.map((att) => (
                      <div key={att.id} className="p-2.5 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-medium text-slate-800">{att.fileName}</span>
                          <span className="text-[11px] text-slate-500 mr-2">
                            {toPersianDigits(att.sizeKb)} کیلوبایت · {att.uploadedByName}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {formatShamsiDisplay(att.uploadedAtShamsi)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Per-Task Dedicated Progress Reports */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                <h4 className="text-xs font-bold text-[#0F2942] flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-teal-600" />
                  گزارش پیشرفت اختصاصی این وظیفه
                </h4>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                  <div className="flex items-center gap-3">
                    <label className="text-xs text-slate-600 whitespace-nowrap">درصد پیشرفت جدید:</label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={reportPercent}
                      onChange={(e) => setReportPercent(Number(e.target.value))}
                      className="flex-1 accent-teal-600"
                    />
                    <span className="text-xs font-bold text-[#0F2942] tabular-nums w-10 text-left">
                      {toPersianDigits(reportPercent)}٪
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={reportText}
                    onChange={(e) => setReportText(e.target.value)}
                    placeholder="گزارش اقدامات انجام‌شده برای این وظیفه را بنویسید..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                  <button
                    type="button"
                    onClick={handleAddProgressReport}
                    className="px-3.5 py-1.5 text-xs font-medium bg-[#0D9488] text-white rounded-lg hover:bg-[#0F766E] cursor-pointer"
                  >
                    ثبت گزارش وظیفه
                  </button>
                </div>
                <div className="space-y-2">
                  {selectedTask.progressReports.map((rep) => (
                    <div key={rep.id} className="p-3 border border-slate-200 rounded-lg text-xs space-y-1">
                      <div className="flex items-center justify-between text-slate-500">
                        <span className="font-semibold text-[#0F2942]">{getEmployeeName(rep.authorEmployeeId)}</span>
                        <span className="tabular-nums">
                          {formatShamsiDisplay(rep.dateShamsi)} · پیشرفت {toPersianDigits(rep.progressPercent)}٪
                        </span>
                      </div>
                      <p className="text-slate-700 leading-relaxed">{rep.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Activity Modal (All 13 FKs + Auto Fields) */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setFormOpen(false)}>
          <form
            onSubmit={handleSubmitForm}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#0F2942]">
                  {editingId
                    ? `ویرایش وظیفه ${formState.activityCode}`
                    : formState.parentActivityId
                      ? 'ثبت زیر‌وظیفه جدید'
                      : 'ثبت وظیفه جدید'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تاریخ شمسی ({formatShamsiDisplay(gregorianToShamsi(formState.gregorianDate))})، مدت زمان ({toPersianDigits(previewDuration.durationFormatted)}) و روزهای معطل به صورت خودکار محاسبه می‌شوند.
                </p>
              </div>
              <button type="button" onClick={() => setFormOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="md:col-span-3">
                <label className="block font-medium text-slate-600 mb-1">شرح فعالیت / عنوان وظیفه *</label>
                <input
                  type="text"
                  required
                  value={formState.workDescription || ''}
                  onChange={(e) => setFormState({ ...formState, workDescription: e.target.value })}
                  placeholder="توضیح دقیق اقدام اجرایی..."
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>

              <ShamsiDateInput
                label="تاریخ شروع (شمسی)"
                value={formState.gregorianDate || todayGregorian()}
                onChange={(v) => setFormState({ ...formState, gregorianDate: v })}
              />
              <ShamsiDateInput
                label="مهلت اقدام"
                value={formState.actionDueDate || todayGregorian()}
                onChange={(v) => setFormState({ ...formState, actionDueDate: v })}
              />
              <ShamsiDateInput
                label="مهلت نتیجه"
                value={formState.resultDueDate || todayGregorian()}
                onChange={(v) => setFormState({ ...formState, resultDueDate: v })}
              />

              <div>
                <label className="block font-medium text-slate-600 mb-1">ساعت شروع</label>
                <input
                  type="time"
                  value={formState.startTime || '08:30'}
                  onChange={(e) => setFormState({ ...formState, startTime: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">ساعت پایان</label>
                <input
                  type="time"
                  value={formState.endTime || '12:30'}
                  onChange={(e) => setFormState({ ...formState, endTime: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">وضعیت اجرا</label>
                <select
                  value={formState.executionStatusId || ''}
                  onChange={(e) => setFormState({ ...formState, executionStatusId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {statuses.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} {s.isClosed ? '(بسته)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">کارمند مسئول</label>
                <select
                  value={formState.employeeId || ''}
                  onChange={(e) => setFormState({ ...formState, employeeId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {(canDelegateTasks && delegatableEmployees.length > 0
                    ? delegatableEmployees
                    : employees.filter(
                        (e) => e.id === formState.employeeId || e.id === profile?.employeeId
                      )
                  ).map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({toPersianDigits(e.personnelCode)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">پروژه</label>
                <select
                  value={formState.projectId || ''}
                  onChange={(e) => setFormState({ ...formState, projectId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.projectCode} - {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">قرارداد</label>
                <select
                  value={formState.contractId || ''}
                  onChange={(e) => setFormState({ ...formState, contractId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  <option value="">بدون قرارداد (داخلی)</option>
                  {contracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.contractCode} - {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">موسسه</label>
                <select
                  value={formState.institutionId || ''}
                  onChange={(e) => setFormState({ ...formState, institutionId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {institutions.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">واحد داخلی</label>
                <select
                  value={formState.internalUnitId || ''}
                  onChange={(e) => setFormState({ ...formState, internalUnitId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">اولویت</label>
                <select
                  value={formState.priorityId || ''}
                  onChange={(e) => setFormState({ ...formState, priorityId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {priorities.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">گروه اصلی</label>
                <select
                  value={formState.mainGroupId || ''}
                  onChange={(e) => setFormState({ ...formState, mainGroupId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {mainGroups.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">دسته‌بندی</label>
                <select
                  value={formState.categoryId || ''}
                  onChange={(e) => setFormState({ ...formState, categoryId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {filteredCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">عنوان برنامه</label>
                <select
                  value={formState.programTitleId || ''}
                  onChange={(e) => setFormState({ ...formState, programTitleId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {programTitles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">نوع فعالیت</label>
                <select
                  value={formState.activityTypeId || ''}
                  onChange={(e) => setFormState({ ...formState, activityTypeId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {activityTypes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">پلتفرم انتشار</label>
                <select
                  value={formState.platformId || ''}
                  onChange={(e) => setFormState({ ...formState, platformId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {platforms.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">طرف تعامل</label>
                <select
                  value={formState.stakeholderId || ''}
                  onChange={(e) => setFormState({ ...formState, stakeholderId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {stakeholders.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">نحوه ارتباط</label>
                <select
                  value={formState.commMethodId || ''}
                  onChange={(e) => setFormState({ ...formState, commMethodId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {commMethods.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block font-medium text-slate-600 mb-1">یادداشت‌ها و توضیحات تکمیلی</label>
                <input
                  type="text"
                  value={formState.notes || ''}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-lg cursor-pointer"
              >
                ذخیره وظیفه
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
