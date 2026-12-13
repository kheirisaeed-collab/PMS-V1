import React, { useRef, useState } from 'react';
import { FileCheck2, Upload, CheckCircle2, XCircle, Clock, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatShamsiDisplay, toPersianDigits } from '../utils/jalali';

export const DocumentsView: React.FC = () => {
  const {
    documents,
    projects,
    getLookupList,
    getLookupTitle,
    getEmployeeName,
    getProjectTitle,
    saveDocument,
    actOnDocumentApproval,
    hasPermission,
    showToast,
  } = useWorkspace();

  const canManageDocs = hasPermission('view_documents');
  const canApproveDocs = hasPermission('approve_documents');

  const [selectedDocId, setSelectedDocId] = useState<string | null>(documents[0]?.id || null);
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('مستند فنی');
  const [version, setVersion] = useState('1.0');
  const [projectId, setProjectId] = useState(projects[0]?.id || '');
  const [unitId, setUnitId] = useState('unit_1');
  const [description, setDescription] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileSizeKb, setFileSizeKb] = useState(250);
  const [approvalComment, setApprovalComment] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const units = getLookupList('lkp_InternalUnits');
  const selectedDoc = documents.find((d) => d.id === selectedDocId) || documents[0] || null;

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFileName(f.name);
    setFileSizeKb(Math.max(1, Math.round(f.size / 1024)));
  };

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('عنوان سند الزامی است.', 'error');
      return;
    }
    await saveDocument({
      title: title.trim(),
      category,
      version,
      fileName: fileName || `${title.trim().slice(0, 24)}.pdf`,
      fileSizeKb,
      projectId,
      internalUnitId: unitId,
      description: description.trim(),
    });
    setModalOpen(false);
    setTitle('');
    setDescription('');
    setFileName('');
  };

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    if (!selectedDoc) return;
    await actOnDocumentApproval(selectedDoc.id, decision, approvalComment.trim());
    setApprovalComment('');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-teal-700" />
            مدیریت مستندات و گردش کار تاییدیه چندمرحله‌ای
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ثبت نسخه اسناد، پیوست فایل و بررسی مرحله‌به‌مرحله (کارشناسی ← مدیر واحد ← تصویب مدیریت ارشد)
          </p>
        </div>
        {canManageDocs && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-lg cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            بارگذاری و ارسال سند برای تایید
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Document List */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
          {documents.map((docItem) => (
            <div
              key={docItem.id}
              onClick={() => setSelectedDocId(docItem.id)}
              className={`p-4 cursor-pointer transition-colors ${
                selectedDoc?.id === docItem.id ? 'bg-teal-50/50' : 'hover:bg-slate-50/80'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="mono-num font-bold text-[#0F2942]">{docItem.docCode}</span>
                <span
                  className={`font-semibold ${
                    docItem.overallStatus === 'approved'
                      ? 'text-emerald-700'
                      : docItem.overallStatus === 'rejected'
                        ? 'text-red-700'
                        : 'text-amber-700'
                  }`}
                >
                  {docItem.overallStatus === 'approved'
                    ? 'تصویب نهایی'
                    : docItem.overallStatus === 'rejected'
                      ? 'رد شده / نیاز به اصلاح'
                      : `در انتظار مرحله ${toPersianDigits(docItem.currentStage)}`}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-900 mt-1">{docItem.title}</p>
              <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-1.5">
                <span>نسخه {toPersianDigits(docItem.version)}</span>
                <span>·</span>
                <span>{docItem.category}</span>
                <span>·</span>
                <span>{getLookupTitle(docItem.internalUnitId)}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Multi-Stage Approval Workflow Detail */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {selectedDoc ? (
            <>
              <div className="border-b border-slate-200 pb-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="mono-num font-bold text-[#0F2942]">{selectedDoc.docCode}</span>
                  <span>·</span>
                  <span>فایل: {selectedDoc.fileName} ({toPersianDigits(selectedDoc.fileSizeKb)} کیلوبایت)</span>
                  <span>·</span>
                  <span>تاریخ ثبت: {formatShamsiDisplay(selectedDoc.uploadedDate)}</span>
                </div>
                <h3 className="text-base font-bold text-[#0F2942]">{selectedDoc.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{selectedDoc.description}</p>
                <p className="text-[11px] text-slate-500">
                  پروژه: {getProjectTitle(selectedDoc.projectId)} · ثبت‌کننده: {getEmployeeName(selectedDoc.uploadedByEmployeeId)}
                </p>
              </div>

              {/* Approval Chain Steps */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-[#0F2942]">زنجیره تاییدیه چندمرحله‌ای</h4>
                <div className="space-y-3">
                  {selectedDoc.approvalSteps.map((step) => {
                    const isCurrent =
                      selectedDoc.overallStatus === 'in_review' && step.stage === selectedDoc.currentStage;
                    return (
                      <div
                        key={step.stage}
                        className={`p-4 rounded-lg border ${
                          isCurrent ? 'border-teal-500 bg-teal-50/30' : 'border-slate-200 bg-slate-50/40'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2 font-semibold text-[#0F2942]">
                            {step.status === 'approved' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : step.status === 'rejected' ? (
                              <XCircle className="w-4 h-4 text-red-600" />
                            ) : (
                              <Clock className="w-4 h-4 text-amber-600" />
                            )}
                            <span>
                              مرحله {toPersianDigits(step.stage)}: {step.stageTitle}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {step.actedAtShamsi ? formatShamsiDisplay(step.actedAtShamsi) : isCurrent ? 'مرحله جاری' : 'در انتظار'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1.5">
                          مسئول تایید: {step.approverName}
                          {step.comment ? ` · نظر: ${step.comment}` : ''}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Approval Action Box */}
              {selectedDoc.overallStatus === 'in_review' && canApproveDocs && (
                <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 space-y-3 text-xs">
                  <label className="block font-bold text-[#0F2942]">
                    اعلام نظر برای مرحله {toPersianDigits(selectedDoc.currentStage)}
                  </label>
                  <input
                    type="text"
                    value={approvalComment}
                    onChange={(e) => setApprovalComment(e.target.value)}
                    placeholder="توضیحات تایید یا موارد نیازمند اصلاح را وارد کنید..."
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDecision('approved')}
                      className="px-4 py-2 font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
                    >
                      تایید و ارجاع به مرحله بعد
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecision('rejected')}
                      className="px-4 py-2 font-medium bg-white border border-red-300 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                    >
                      رد و برگشت برای اصلاح
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-slate-500 text-center py-10">سندی برای نمایش انتخاب نشده است.</p>
          )}
        </div>
      </div>

      {/* Upload Document Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setModalOpen(false)}>
          <form
            onSubmit={handleCreateDoc}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F2942]">ثبت و بارگذاری مستند جدید</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">عنوان سند *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">دسته‌بندی سند</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
                    <option value="مستند فنی">مستند فنی</option>
                    <option value="آیین‌نامه مالی">آیین‌نامه مالی</option>
                    <option value="قرارداد و الحاقیه">قرارداد و الحاقیه</option>
                    <option value="گزارش مدیریتی">گزارش مدیریتی</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">نسخه</label>
                  <input type="text" value={version} onChange={(e) => setVersion(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num" />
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
                  <label className="block font-medium text-slate-600 mb-1">واحد متولی</label>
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
                <label className="block font-medium text-slate-600 mb-1">انتخاب فایل پیوست</label>
                <input ref={fileInputRef} type="file" onChange={handleFilePick} className="hidden" />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2.5 px-3 border border-dashed border-slate-300 rounded-lg text-slate-600 hover:border-teal-600 cursor-pointer"
                >
                  {fileName ? `${fileName} (${toPersianDigits(fileSizeKb)} KB)` : 'کلیک جهت انتخاب فایل (PDF، DOCX، XLSX...)'}
                </button>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">توضیحات</label>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs text-slate-600 cursor-pointer">
                انصراف
              </button>
              <button type="submit" className="px-5 py-2 text-xs font-medium bg-[#0D9488] text-white rounded-lg hover:bg-[#0F766E] cursor-pointer">
                ثبت و آغاز چرخه تایید
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
