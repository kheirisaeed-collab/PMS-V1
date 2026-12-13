import React, { useState } from 'react';
import {
  FolderKanban,
  FileSignature,
  Users,
  Plus,
  Trash2,
  Edit3,
  KeyRound,
  Shield,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  ALL_PERMISSIONS,
  DELEGATION_RANK_LABELS,
  PERMISSION_LABELS,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_DELEGATION_RANK,
  ROLE_LABELS,
  type Employee,
  type PermissionKey,
  type UserRole,
} from '../types/models';
import { formatCompactRial, formatShamsiDisplay, toPersianDigits, todayGregorian } from '../utils/jalali';
import { ShamsiDateInput } from './ShamsiDateInput';

export const ProjectsContractsView: React.FC = () => {
  const {
    projects,
    contracts,
    employees,
    getLookupList,
    getLookupTitle,
    getEmployeeName,
    getContractTitle,
    saveProject,
    deleteProject,
    saveContract,
    deleteContract,
    saveEmployee,
    deleteEmployee,
    hasPermission,
  } = useWorkspace();

  const canManageProjects = hasPermission('manage_projects');
  const canManageEmployees = hasPermission('manage_employees');

  const [subTab, setSubTab] = useState<'projects' | 'contracts' | 'employees'>('projects');

  // Project inline form
  const [prjCode, setPrjCode] = useState('');
  const [prjTitle, setPrjTitle] = useState('');
  const [prjType, setPrjType] = useState<'contractual' | 'internal'>('contractual');
  const [prjContractId, setPrjContractId] = useState('');
  const [prjInstId, setPrjInstId] = useState('inst_1');
  const [prjMgrId, setPrjMgrId] = useState(employees[0]?.id || 'emp_1');

  // Contract inline form
  const [cntCode, setCntCode] = useState('');
  const [cntTitle, setCntTitle] = useState('');
  const [cntInstId, setCntInstId] = useState('inst_1');
  const [cntStart, setCntStart] = useState(todayGregorian());
  const [cntEnd, setCntEnd] = useState(todayGregorian());
  const [cntAmount, setCntAmount] = useState('');

  // Employee + User Account + RBAC Permissions form
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);
  const [empCode, setEmpCode] = useState('');
  const [empName, setEmpName] = useState('');
  const [empJob, setEmpJob] = useState('');
  const [empUnit, setEmpUnit] = useState('unit_1');
  const [empRole, setEmpRole] = useState<UserRole>('employee');
  const [empDelegationRank, setEmpDelegationRank] = useState<number>(ROLE_DELEGATION_RANK.employee);
  const [empUsername, setEmpUsername] = useState('');
  const [empPassword, setEmpPassword] = useState('');
  const [showEmpPassword, setShowEmpPassword] = useState(false);
  const [empIsActive, setEmpIsActive] = useState(true);
  const [empPermissions, setEmpPermissions] = useState<PermissionKey[]>([
    ...ROLE_DEFAULT_PERMISSIONS.employee,
  ]);
  const [showPermMatrix, setShowPermMatrix] = useState(false);
  const [empSaving, setEmpSaving] = useState(false);
  const [empFormMsg, setEmpFormMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const institutions = getLookupList('lkp_Institutions');
  const units = getLookupList('lkp_InternalUnits');

  const resetEmployeeForm = () => {
    setEditingEmpId(null);
    setEmpCode('');
    setEmpName('');
    setEmpJob('');
    setEmpUnit(units[0]?.id || 'unit_1');
    setEmpRole('employee');
    setEmpDelegationRank(ROLE_DELEGATION_RANK.employee);
    setEmpUsername('');
    setEmpPassword('');
    setShowEmpPassword(false);
    setEmpIsActive(true);
    setEmpPermissions([...ROLE_DEFAULT_PERMISSIONS.employee]);
    setShowPermMatrix(false);
    setEmpFormMsg(null);
  };

  const handleSelectEditEmployee = (emp: Employee) => {
    setEditingEmpId(emp.id);
    setEmpCode(emp.personnelCode);
    setEmpName(emp.fullName);
    setEmpJob(emp.jobTitle);
    setEmpUnit(emp.internalUnitId);
    setEmpRole(emp.role);
    setEmpDelegationRank(emp.delegationRank ?? ROLE_DELEGATION_RANK[emp.role] ?? 4);
    setEmpUsername(emp.username || '');
    setEmpPassword('');
    setShowEmpPassword(false);
    setEmpIsActive(emp.isActive);
    setEmpPermissions(
      emp.permissions && emp.permissions.length > 0
        ? [...emp.permissions]
        : [...ROLE_DEFAULT_PERMISSIONS[emp.role]]
    );
    setShowPermMatrix(true);
    setEmpFormMsg(null);
  };

  const handleRoleChange = (nextRole: UserRole) => {
    setEmpRole(nextRole);
    setEmpDelegationRank(ROLE_DELEGATION_RANK[nextRole]);
    setEmpPermissions([...ROLE_DEFAULT_PERMISSIONS[nextRole]]);
  };

  const togglePermission = (perm: PermissionKey) => {
    setEmpPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prjTitle.trim()) return;
    await saveProject({
      projectCode: prjCode.trim() || undefined,
      title: prjTitle.trim(),
      projectType: prjType,
      contractId: prjType === 'contractual' ? prjContractId : '',
      institutionId: prjInstId,
      managerEmployeeId: prjMgrId,
    });
    setPrjCode('');
    setPrjTitle('');
  };

  const handleAddContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cntTitle.trim()) return;
    await saveContract({
      contractCode: cntCode.trim() || undefined,
      title: cntTitle.trim(),
      institutionId: cntInstId,
      startDate: cntStart,
      endDate: cntEnd,
      totalAmountRial: Number(cntAmount || 0),
    });
    setCntCode('');
    setCntTitle('');
    setCntAmount('');
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmpFormMsg(null);
    if (!empName.trim() || !empCode.trim()) {
      setEmpFormMsg({ type: 'error', text: 'کد پرسنلی و نام کامل الزامی هستند.' });
      return;
    }

    const cleanUsername = empUsername.trim().toLowerCase();
    const editingExisting = editingEmpId ? employees.find((item) => item.id === editingEmpId) : undefined;
    if (cleanUsername && !/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
      setEmpFormMsg({
        type: 'error',
        text: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر و شامل حروف انگلیسی، عدد یا . _ - باشد.',
      });
      return;
    }
    if (cleanUsername && !editingExisting?.hasAccount && empPassword.length < 8) {
      setEmpFormMsg({
        type: 'error',
        text: 'برای ایجاد حساب کاربری جدید، تعیین رمز عبور با حداقل ۸ کاراکتر الزامی است.',
      });
      return;
    }
    if (empPassword && empPassword.length < 8) {
      setEmpFormMsg({
        type: 'error',
        text: 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.',
      });
      return;
    }

    setEmpSaving(true);
    try {
      const res = await saveEmployee({
        id: editingEmpId || undefined,
        personnelCode: empCode.trim(),
        fullName: empName.trim(),
        jobTitle: empJob.trim() || 'کارشناس',
        internalUnitId: empUnit,
        role: empRole,
        delegationRank: empDelegationRank,
        username: cleanUsername || undefined,
        hasAccount: Boolean(cleanUsername),
        permissions: empPermissions,
        isActive: empIsActive,
        password: empPassword || undefined,
      });
      if (!res.ok) {
        setEmpFormMsg({ type: 'error', text: res.error || 'خطا در ذخیره اطلاعات کارمند.' });
      } else {
        setEmpFormMsg({
          type: 'success',
          text: editingEmpId
            ? 'اطلاعات کارمند، حساب کاربری و سطح دسترسی با موفقیت به‌روزرسانی شد.'
            : 'کارمند جدید به همراه نقش و دسترسی‌های تعریف‌شده ثبت شد.',
        });
        resetEmployeeForm();
      }
    } finally {
      setEmpSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#0F2942]">پروژه‌ها، قراردادها و مدیریت کارکنان و کاربری‌ها</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            تعریف پروژه‌ها و قراردادهای سازمان، ثبت پرسنل، ایجاد نام کاربری و رمز عبور و تنظیم دقیق سطوح دسترسی و ارجاعات
          </p>
        </div>
        <div className="flex items-center p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('projects')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              subTab === 'projects' ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-600'
            }`}
          >
            <FolderKanban className="w-3.5 h-3.5" />
            پروژه‌ها ({toPersianDigits(projects.length)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('contracts')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              subTab === 'contracts' ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-600'
            }`}
          >
            <FileSignature className="w-3.5 h-3.5" />
            قراردادها ({toPersianDigits(contracts.length)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('employees')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              subTab === 'employees' ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-600'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            کارکنان و کاربری‌ها ({toPersianDigits(employees.length)})
          </button>
        </div>
      </div>

      {/* PROJECTS */}
      {subTab === 'projects' && (
        <div className="space-y-4">
          {canManageProjects && (
            <form
              onSubmit={handleAddProject}
              className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-6 gap-3 text-xs items-end"
            >
              <div>
                <label className="block text-slate-600 mb-1">کد پروژه</label>
                <input
                  type="text"
                  value={prjCode}
                  onChange={(e) => setPrjCode(e.target.value)}
                  placeholder="PRJ-04"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-slate-600 mb-1">عنوان پروژه *</label>
                <input
                  type="text"
                  required
                  value={prjTitle}
                  onChange={(e) => setPrjTitle(e.target.value)}
                  placeholder="نام پروژه..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">نوع پروژه</label>
                <select
                  value={prjType}
                  onChange={(e) => setPrjType(e.target.value as 'contractual' | 'internal')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  <option value="contractual">قراردادی</option>
                  <option value="internal">داخلی شرکت</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">قرارداد / موسسه</label>
                {prjType === 'contractual' ? (
                  <select
                    value={prjContractId}
                    onChange={(e) => setPrjContractId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  >
                    <option value="">انتخاب قرارداد...</option>
                    {contracts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.contractCode}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={prjInstId}
                    onChange={(e) => setPrjInstId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  >
                    {institutions.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0D9488] text-white font-medium rounded-lg hover:bg-[#0F766E] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                افزودن پروژه
              </button>
              <div className="md:col-span-2">
                <label className="block text-slate-600 mb-1">مدیر پروژه</label>
                <select
                  value={prjMgrId}
                  onChange={(e) => setPrjMgrId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.jobTitle})
                    </option>
                  ))}
                </select>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-3 px-4 text-right">کد پروژه</th>
                  <th className="py-3 px-4 text-right">عنوان</th>
                  <th className="py-3 px-4 text-right">نوع پروژه</th>
                  <th className="py-3 px-4 text-right">موسسه / قرارداد</th>
                  <th className="py-3 px-4 text-right">مدیر پروژه</th>
                  {canManageProjects && <th className="py-3 px-4 text-right">حذف</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 mono-num font-bold text-[#0F2942]">{p.projectCode}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{p.title}</td>
                    <td className="py-3 px-4 text-slate-700">
                      {p.projectType === 'contractual' ? 'قراردادی' : 'داخلی شرکت'}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {getLookupTitle(p.institutionId)}
                      {p.contractId ? ` · ${getContractTitle(p.contractId)}` : ''}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{getEmployeeName(p.managerEmployeeId)}</td>
                    {canManageProjects && (
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => void deleteProject(p.id)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CONTRACTS */}
      {subTab === 'contracts' && (
        <div className="space-y-4">
          {canManageProjects && (
            <form
              onSubmit={handleAddContract}
              className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-6 gap-3 text-xs items-end"
            >
              <div>
                <label className="block text-slate-600 mb-1">کد قرارداد</label>
                <input
                  type="text"
                  value={cntCode}
                  onChange={(e) => setCntCode(e.target.value)}
                  placeholder="CNT-1405-03"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-slate-600 mb-1">عنوان قرارداد *</label>
                <input
                  type="text"
                  required
                  value={cntTitle}
                  onChange={(e) => setCntTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">موسسه کارفرما</label>
                <select
                  value={cntInstId}
                  onChange={(e) => setCntInstId(e.target.value)}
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
                <label className="block text-slate-600 mb-1">مبلغ کل (ریال)</label>
                <input
                  type="number"
                  value={cntAmount}
                  onChange={(e) => setCntAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0D9488] text-white font-medium rounded-lg hover:bg-[#0F766E] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                ثبت قرارداد
              </button>
              <ShamsiDateInput label="تاریخ شروع قرارداد" value={cntStart} onChange={setCntStart} className="md:col-span-2" />
              <ShamsiDateInput label="تاریخ پایان قرارداد" value={cntEnd} onChange={setCntEnd} className="md:col-span-2" />
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-3 px-4 text-right">کد قرارداد</th>
                  <th className="py-3 px-4 text-right">عنوان قرارداد</th>
                  <th className="py-3 px-4 text-right">موسسه کارفرما</th>
                  <th className="py-3 px-4 text-right">بازه شمسی</th>
                  <th className="py-3 px-4 text-right">مبلغ کل</th>
                  {canManageProjects && <th className="py-3 px-4 text-right">حذف</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contracts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 mono-num font-bold text-[#0F2942]">{c.contractCode}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{c.title}</td>
                    <td className="py-3 px-4 text-slate-600">{getLookupTitle(c.institutionId)}</td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">
                      {formatShamsiDisplay(c.startDate)} تا {formatShamsiDisplay(c.endDate)}
                    </td>
                    <td className="py-3 px-4 tabular-nums font-semibold text-[#0F2942]">
                      {formatCompactRial(c.totalAmountRial)}
                    </td>
                    {canManageProjects && (
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => void deleteContract(c.id)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EMPLOYEES + USER ACCOUNTS + RBAC */}
      {subTab === 'employees' && (
        <div className="space-y-4">
          {canManageEmployees && (
            <form onSubmit={handleSaveEmployee} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-teal-600" />
                  <h3 className="text-xs font-bold text-[#0F2942]">
                    {editingEmpId
                      ? 'ویرایش کارمند، حساب کاربری و سطح دسترسی'
                      : 'تعریف کارمند جدید همراه با حساب کاربری، نقش و سطوح دسترسی'}
                  </h3>
                </div>
                {editingEmpId && (
                  <button
                    type="button"
                    onClick={resetEmployeeForm}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    انصراف از ویرایش
                  </button>
                )}
              </div>

              {empFormMsg && (
                <div
                  className={`p-3 rounded-lg border flex items-center gap-2 ${
                    empFormMsg.type === 'error'
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  {empFormMsg.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{empFormMsg.text}</span>
                </div>
              )}

              {/* Basic Employee Identity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">کد پرسنلی (یکتا) *</label>
                  <input
                    type="text"
                    required
                    value={empCode}
                    onChange={(e) => setEmpCode(e.target.value)}
                    placeholder="1006"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">نام و نام خانوادگی *</label>
                  <input
                    type="text"
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder="مثلاً: رضا محمدی"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">سمت سازمانی</label>
                  <input
                    type="text"
                    value={empJob}
                    onChange={(e) => setEmpJob(e.target.value)}
                    placeholder="کارشناس اجرایی"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">واحد داخلی</label>
                  <select
                    value={empUnit}
                    onChange={(e) => setEmpUnit(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={empIsActive}
                      onChange={(e) => setEmpIsActive(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600"
                    />
                    <span className="text-slate-700 font-medium">حساب و پرسنل فعال باشد</span>
                  </label>
                </div>
              </div>

              {/* Account Credentials & Role / Delegation Level */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F2942]">
                  <KeyRound className="w-3.5 h-3.5 text-teal-600" />
                  <span>حساب کاربری ورود به سامانه، نقش و سلسله‌مراتب ارجاع</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">نام کاربری (انگلیسی)</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={empUsername}
                      onChange={(e) => setEmpUsername(e.target.value)}
                      placeholder="r.mohammadi"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono text-left"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">
                      {editingEmpId ? 'رمز عبور جدید (در صورت تغییر)' : 'رمز عبور (حداقل ۸ کاراکتر)'}
                    </label>
                    <div className="relative">
                      <input
                        type={showEmpPassword ? 'text' : 'password'}
                        dir="ltr"
                        value={empPassword}
                        onChange={(e) => setEmpPassword(e.target.value)}
                        placeholder={editingEmpId ? 'خالی = بدون تغییر' : '••••••••'}
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg font-mono text-left"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEmpPassword((p) => !p)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showEmpPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">نقش سیستمی</label>
                    <select
                      value={empRole}
                      onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                    >
                      {Object.entries(ROLE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">سطح ارجاع سازمانی</label>
                    <select
                      value={empDelegationRank}
                      onChange={(e) => setEmpDelegationRank(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                    >
                      {Object.entries(DELEGATION_RANK_LABELS).map(([rank, label]) => (
                        <option key={rank} value={rank}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Expandable Granular Permissions Matrix */}
                <div className="pt-2 border-t border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPermMatrix((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2942] hover:text-teal-700 cursor-pointer"
                    >
                      {showPermMatrix ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      <span>
                        دسترسی‌های اختصاصی بخش‌های سامانه ({toPersianDigits(empPermissions.length)} از{' '}
                        {toPersianDigits(ALL_PERMISSIONS.length)} مجوز فعال)
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEmpPermissions([...ROLE_DEFAULT_PERMISSIONS[empRole]]);
                        setEmpDelegationRank(ROLE_DELEGATION_RANK[empRole]);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-teal-700 hover:text-teal-900 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      بازنشانی به پیش‌فرض نقش
                    </button>
                  </div>

                  {showPermMatrix && (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {ALL_PERMISSIONS.map((perm) => {
                        const checked = empPermissions.includes(perm);
                        return (
                          <label
                            key={perm}
                            className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                              checked
                                ? 'bg-teal-50/70 border-teal-200 text-[#0F2942]'
                                : 'bg-white border-slate-200 text-slate-600'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePermission(perm)}
                              className="rounded border-slate-300 text-teal-600"
                            />
                            <span className="text-[11px] font-medium">{PERMISSION_LABELS[perm]}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                {editingEmpId && (
                  <button
                    type="button"
                    onClick={resetEmployeeForm}
                    className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    انصراف
                  </button>
                )}
                <button
                  type="submit"
                  disabled={empSaving}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2 bg-[#0D9488] text-white font-medium rounded-lg hover:bg-[#0F766E] disabled:opacity-60 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {empSaving
                      ? 'در حال ذخیره...'
                      : editingEmpId
                      ? 'ذخیره تغییرات کارمند و دسترسی‌ها'
                      : 'ثبت کارمند و کاربری'}
                  </span>
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-3 px-4 text-right">کد پرسنلی</th>
                  <th className="py-3 px-4 text-right">نام و سمت</th>
                  <th className="py-3 px-4 text-right">واحد داخلی</th>
                  <th className="py-3 px-4 text-right">حساب کاربری</th>
                  <th className="py-3 px-4 text-right">نقش و سطح ارجاع</th>
                  <th className="py-3 px-4 text-right">مجوزها</th>
                  <th className="py-3 px-4 text-right">وضعیت</th>
                  {canManageEmployees && <th className="py-3 px-4 text-right">عملیات</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((e) => {
                  const rank = e.delegationRank ?? ROLE_DELEGATION_RANK[e.role] ?? 4;
                  const permCount = (e.permissions && e.permissions.length > 0
                    ? e.permissions
                    : ROLE_DEFAULT_PERMISSIONS[e.role]
                  ).length;
                  return (
                    <tr
                      key={e.id}
                      className={`hover:bg-slate-50/70 ${editingEmpId === e.id ? 'bg-teal-50/40' : ''}`}
                    >
                      <td className="py-3 px-4 mono-num font-bold text-[#0F2942]">
                        {toPersianDigits(e.personnelCode)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{e.fullName}</p>
                        <p className="text-[11px] text-slate-500">{e.jobTitle}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{getLookupTitle(e.internalUnitId)}</td>
                      <td className="py-3 px-4">
                        {e.username ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[#0F2942] font-mono text-[11px]">
                            <KeyRound className="w-3 h-3 text-teal-600" />
                            {e.username}
                          </span>
                        ) : (
                          <span className="text-slate-400">بدون کاربری</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-teal-800 font-medium">{ROLE_LABELS[e.role]}</p>
                        <p className="text-[11px] text-slate-500">
                          {DELEGATION_RANK_LABELS[rank] || `سطح ${toPersianDigits(rank)}`}
                        </p>
                      </td>
                      <td className="py-3 px-4 tabular-nums text-slate-600">
                        {toPersianDigits(permCount)} مجوز
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                            e.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {e.isActive ? 'فعال' : 'غیرفعال'}
                        </span>
                      </td>
                      {canManageEmployees && (
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSelectEditEmployee(e)}
                              title="ویرایش کارمند و دسترسی‌ها"
                              className="p-1 text-slate-500 hover:text-teal-700 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteEmployee(e.id)}
                              title="حذف کارمند"
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
