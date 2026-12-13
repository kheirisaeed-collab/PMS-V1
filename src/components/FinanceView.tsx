import React, { useMemo, useState } from 'react';
import {
  Plus,
  Wallet,
  CreditCard,
  Trash2,
  FileSpreadsheet,
  Printer,
  X,
  BellRing,
  ClipboardList,
  History,
  Edit3,
  CheckCircle2,
  PhoneCall,
  ArrowLeft,
  FileText,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  INVOICE_FOLLOWUP_STAGES,
  INVOICE_STAGE_LABEL_MAP,
  type Invoice,
  type InvoiceFollowUpStage,
} from '../types/models';
import {
  formatCompactRial,
  formatRial,
  formatShamsiDisplay,
  toPersianDigits,
  todayGregorian,
} from '../utils/jalali';
import { ShamsiDateInput } from './ShamsiDateInput';
import {
  exportDetailedDossierPdf,
  exportHtmlReportAsPdf,
  exportRowsToExcel,
} from '../utils/exportUtils';

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  paid: 'تسویه‌شده',
  partial: 'پرداخت جزئی',
  overdue: 'معوق',
  unpaid: 'در انتظار پرداخت',
};

const FOLLOWUP_CHANNELS = ['تماس تلفنی', 'مکاتبه رسمی', 'جلسه حضوری', 'پیام و ایمیل مالی', 'پیگیری حضوری کارفرما'];

export const FinanceView: React.FC = () => {
  const {
    invoices,
    invoicePayments,
    projects,
    contracts,
    getLookupList,
    getLookupTitle,
    getProjectTitle,
    getContractTitle,
    saveInvoice,
    deleteInvoice,
    addInvoicePayment,
    deleteInvoicePayment,
    addInvoiceFollowUp,
    updateInvoiceFollowUpStage,
    hasPermission,
    showToast,
  } = useWorkspace();

  const canManageFinance = hasPermission('manage_finance');

  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'partial' | 'paid' | 'overdue'>('all');
  const [stageFilter, setStageFilter] = useState<'all' | InvoiceFollowUpStage>('all');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(invoices[0]?.id || null);
  const [detailTab, setDetailTab] = useState<'followups' | 'payments' | 'history'>('followups');

  // Create / Edit invoice modal
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [invForm, setInvForm] = useState<Partial<Invoice>>({});

  // New payment form inside detail
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayGregorian());
  const [payType, setPayType] = useState('پیش‌پرداخت / قسط');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  // New follow-up form inside detail
  const [fuStage, setFuStage] = useState<InvoiceFollowUpStage>('under_review');
  const [fuChannel, setFuChannel] = useState<string>(FOLLOWUP_CHANNELS[0]);
  const [fuContact, setFuContact] = useState('');
  const [fuDate, setFuDate] = useState(todayGregorian());
  const [fuNextDate, setFuNextDate] = useState(todayGregorian());
  const [fuSummary, setFuSummary] = useState('');
  const [fuNextAction, setFuNextAction] = useState('');
  const [fuSaving, setFuSaving] = useState(false);

  const institutions = getLookupList('lkp_Institutions');

  const filteredInvoices = useMemo(
    () =>
      invoices.filter((i) => {
        if (statusFilter !== 'all' && i.paymentStatus !== statusFilter) return false;
        const currentStage = i.followUpStage || 'issued';
        if (stageFilter !== 'all' && currentStage !== stageFilter) return false;
        return true;
      }),
    [invoices, statusFilter, stageFilter]
  );

  const selectedInvoice = useMemo(
    () => invoices.find((i) => i.id === selectedInvoiceId) || filteredInvoices[0] || null,
    [invoices, selectedInvoiceId, filteredInvoices]
  );

  const selectedPayments = useMemo(
    () => (selectedInvoice ? invoicePayments.filter((p) => p.invoiceId === selectedInvoice.id) : []),
    [invoicePayments, selectedInvoice]
  );

  const selectedFollowUps = useMemo(
    () => (selectedInvoice?.followUps ? [...selectedInvoice.followUps].reverse() : []),
    [selectedInvoice]
  );

  const selectedChangeLogs = useMemo(
    () => (selectedInvoice?.changeLogs ? [...selectedInvoice.changeLogs].reverse() : []),
    [selectedInvoice]
  );

  const totals = useMemo(() => {
    const amount = invoices.reduce((s, i) => s + i.amountRial, 0);
    const paid = invoices.reduce((s, i) => s + i.totalPrepayment, 0);
    const remaining = invoices.reduce((s, i) => s + i.remainingBalance, 0);
    const overdueCount = invoices.filter((i) => i.paymentStatus === 'overdue').length;
    return { amount, paid, remaining, overdueCount };
  }, [invoices]);

  const openCreateInvoice = () => {
    setInvForm({
      invoiceNumber: `INV-1405-${101 + invoices.length}`,
      invoiceDescription: '',
      issueDate: todayGregorian(),
      actionDate: todayGregorian(),
      reminderDate: todayGregorian(),
      amountRial: 0,
      letterNumber: '',
      followUpNotes: '',
      followUpStage: 'issued',
      institutionId: institutions[0]?.id || '',
      projectId: projects[0]?.id || '',
      contractId: contracts[0]?.id || '',
    });
    setInvModalOpen(true);
  };

  const openEditInvoice = (inv: Invoice) => {
    setInvForm({ ...inv });
    setInvModalOpen(true);
  };

  const handleSaveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invForm.invoiceDescription?.trim() || !invForm.amountRial || invForm.amountRial <= 0) {
      showToast('شرح فاکتور و مبلغ معتبر ریالی الزامی است.', 'error');
      return;
    }
    await saveInvoice(invForm);
    setInvModalOpen(false);
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    const numeric = Number(payAmount);
    if (!numeric || numeric <= 0) {
      showToast('مبلغ پرداخت باید بزرگتر از صفر باشد.', 'error');
      return;
    }
    await addInvoicePayment({
      invoiceId: selectedInvoice.id,
      paymentDate: payDate,
      paymentAmountRial: numeric,
      paymentType: payType,
      referenceNumber: payRef || `REF-${Date.now().toString().slice(-6)}`,
      notes: payNotes,
    });
    setPayAmount('');
    setPayRef('');
    setPayNotes('');
  };

  const handleAddFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    if (!fuSummary.trim()) {
      showToast('وارد کردن شرح پیگیری انجام‌شده الزامی است.', 'error');
      return;
    }
    setFuSaving(true);
    try {
      await addInvoiceFollowUp(selectedInvoice.id, {
        stage: fuStage,
        channel: fuChannel,
        contactPerson: fuContact.trim() || 'مسئول مالی کارفرما',
        summary: fuSummary.trim(),
        nextAction: fuNextAction.trim(),
        nextFollowUpDate: fuNextDate,
        dateGregorian: fuDate,
      });
      setFuContact('');
      setFuSummary('');
      setFuNextAction('');
    } finally {
      setFuSaving(false);
    }
  };

  const handleQuickStageChange = async (stage: InvoiceFollowUpStage) => {
    if (!selectedInvoice || !canManageFinance) return;
    if ((selectedInvoice.followUpStage || 'issued') === stage) return;
    await updateInvoiceFollowUpStage(selectedInvoice.id, stage, 'تغییر مرحله از نوار روند پیگیری فاکتور');
    setFuStage(stage);
  };

  // Global Excel export (all filtered invoices + follow-up stage & latest summary)
  const handleExportExcel = () => {
    exportRowsToExcel(
      filteredInvoices.map((i) => {
        const fList = i.followUps || [];
        const latestFollowUp = fList.length > 0 ? fList[fList.length - 1] : null;
        return {
          شماره_فاکتور: i.invoiceNumber,
          شرح_فاکتور: i.invoiceDescription,
          موسسه: getLookupTitle(i.institutionId),
          پروژه: getProjectTitle(i.projectId),
          شماره_نامه: i.letterNumber,
          تاریخ_صدور: formatShamsiDisplay(i.issueDate),
          تاریخ_سررسید: formatShamsiDisplay(i.actionDate),
          مبلغ_کل_ریال: i.amountRial,
          جمع_پرداختی_ریال: i.totalPrepayment,
          مانده_حساب_ریال: i.remainingBalance,
          وضعیت_پرداخت: PAYMENT_STATUS_LABEL[i.paymentStatus] || i.paymentStatus,
          مرحله_پیگیری: INVOICE_STAGE_LABEL_MAP[i.followUpStage || 'issued'],
          تعداد_پیگیری: fList.length,
          آخرین_پیگیری: latestFollowUp ? `${latestFollowUp.dateShamsi} - ${latestFollowUp.summary}` : i.followUpNotes || '',
          تعداد_تغییرات_ثبت‌شده: (i.changeLogs || []).length,
        };
      }),
      'گزارش_فاکتورها',
      'Jaraqeh_Finance'
    );
  };

  // Global PDF export
  const handleExportPdf = () => {
    exportHtmlReportAsPdf(
      'گزارش جامع مالی، فاکتورها و وضعیت پیگیری',
      `سامانه مدیریت جرقه · جمع کل فاکتورها: ${formatCompactRial(totals.amount)} · مانده قابل وصول: ${formatCompactRial(totals.remaining)}`,
      ['شماره فاکتور', 'شرح', 'پروژه', 'مرحله پیگیری', 'سررسید شمسی', 'مبلغ کل', 'پرداخت‌شده', 'مانده', 'وضعیت'],
      filteredInvoices.map((i) => [
        i.invoiceNumber,
        i.invoiceDescription,
        getProjectTitle(i.projectId),
        INVOICE_STAGE_LABEL_MAP[i.followUpStage || 'issued'],
        formatShamsiDisplay(i.actionDate),
        formatRial(i.amountRial),
        formatRial(i.totalPrepayment),
        formatRial(i.remainingBalance),
        PAYMENT_STATUS_LABEL[i.paymentStatus] || i.paymentStatus,
      ])
    );
  };

  // Detailed Single-Invoice Dossier PDF (Summary + Payments + Follow-Ups + Change History)
  const handleExportDetailedInvoicePdf = () => {
    if (!selectedInvoice) return;
    const inv = selectedInvoice;
    const stageLabel = INVOICE_STAGE_LABEL_MAP[inv.followUpStage || 'issued'];
    exportDetailedDossierPdf(
      `گزارش تفصیلی فاکتور ${inv.invoiceNumber}`,
      `${inv.invoiceDescription} · کارفرما: ${getLookupTitle(inv.institutionId)} · پروژه: ${getProjectTitle(inv.projectId)}`,
      [
        { label: 'شماره فاکتور / نامه', value: `${inv.invoiceNumber} · ${inv.letterNumber || '—'}` },
        { label: 'مرحله فعلی پیگیری', value: stageLabel },
        { label: 'مبلغ کل فاکتور', value: formatRial(inv.amountRial) },
        { label: 'جمع پرداخت‌شده', value: formatRial(inv.totalPrepayment) },
        { label: 'مانده قابل وصول', value: formatRial(inv.remainingBalance) },
        { label: 'وضعیت پرداخت', value: PAYMENT_STATUS_LABEL[inv.paymentStatus] || inv.paymentStatus },
        { label: 'تاریخ صدور / سررسید', value: `${formatShamsiDisplay(inv.issueDate)} تا ${formatShamsiDisplay(inv.actionDate)}` },
        { label: 'قرارداد مرتبط', value: inv.contractId ? getContractTitle(inv.contractId) : 'بدون قرارداد' },
      ],
      [
        {
          title: `سوابق پیگیری‌های انجام‌شده (${toPersianDigits(selectedFollowUps.length)} مورد)`,
          headers: ['تاریخ شمسی', 'مرحله پیگیری', 'روش پیگیری', 'طرف پیگیری', 'شرح پیگیری انجام‌شده', 'اقدام بعدی', 'ثبت‌کننده'],
          rows: selectedFollowUps.map((f) => [
            f.dateShamsi,
            INVOICE_STAGE_LABEL_MAP[f.stage] || f.stage,
            f.channel,
            f.contactPerson || '—',
            f.summary,
            f.nextAction ? `${f.nextAction}${f.nextFollowUpDate ? ` (${formatShamsiDisplay(f.nextFollowUpDate)})` : ''}` : '—',
            f.recordedByName,
          ]),
          emptyMessage: 'هنوز پیگیری ساختاریافته‌ای برای این فاکتور ثبت نشده است.',
        },
        {
          title: `سوابق مراحل پرداخت (${toPersianDigits(selectedPayments.length)} تراکنش)`,
          headers: ['تاریخ پرداخت', 'نوع پرداخت', 'مبلغ پرداختی', 'شماره پیگیری', 'توضیحات'],
          rows: selectedPayments.map((p) => [
            formatShamsiDisplay(p.paymentDate),
            p.paymentType,
            formatRial(p.paymentAmountRial),
            p.referenceNumber,
            p.notes || '—',
          ]),
          emptyMessage: 'هنوز پرداختی برای این فاکتور ثبت نشده است.',
        },
        {
          title: `روند کامل تغییرات فاکتور (${toPersianDigits(selectedChangeLogs.length)} رویداد)`,
          headers: ['تاریخ و ساعت', 'اقدام‌کننده', 'بخش تغییریافته', 'مقدار قبلی', 'مقدار جدید', 'توضیحات'],
          rows: selectedChangeLogs.map((c) => [
            `${c.dateShamsi} - ${c.time}`,
            c.actorName,
            c.fieldLabel,
            c.previousValue || '—',
            c.newValue || '—',
            c.note || '—',
          ]),
          emptyMessage: 'هنوز رویداد تغییری برای این فاکتور ثبت نشده است.',
        },
      ]
    );
  };

  // Detailed Single-Invoice Excel Export (Combined chronological ledger of follow-ups, payments & changes)
  const handleExportDetailedInvoiceExcel = () => {
    if (!selectedInvoice) return;
    const inv = selectedInvoice;
    const rows: Record<string, string | number>[] = [];

    selectedFollowUps.forEach((f) => {
      rows.push({
        شماره_فاکتور: inv.invoiceNumber,
        نوع_رکورد: 'پیگیری انجام‌شده',
        تاریخ_شمسی: f.dateShamsi,
        مرحله_یا_نوع: INVOICE_STAGE_LABEL_MAP[f.stage] || f.stage,
        اقدام‌کننده_یا_طرف_پیگیری: `${f.recordedByName} / ${f.contactPerson || '—'}`,
        جزئیات_یا_تغییر: `[${f.channel}] ${f.summary}`,
        اقدام_بعدی_یا_توضیحات: f.nextAction || '',
      });
    });

    selectedPayments.forEach((p) => {
      rows.push({
        شماره_فاکتور: inv.invoiceNumber,
        نوع_رکورد: 'پرداخت مرحله‌ای',
        تاریخ_شمسی: formatShamsiDisplay(p.paymentDate),
        مرحله_یا_نوع: p.paymentType,
        اقدام‌کننده_یا_طرف_پیگیری: p.referenceNumber,
        جزئیات_یا_تغییر: formatRial(p.paymentAmountRial),
        اقدام_بعدی_یا_توضیحات: p.notes || '',
      });
    });

    selectedChangeLogs.forEach((c) => {
      rows.push({
        شماره_فاکتور: inv.invoiceNumber,
        نوع_رکورد: 'روند تغییرات',
        تاریخ_شمسی: `${c.dateShamsi} ${c.time}`,
        مرحله_یا_نوع: c.fieldLabel,
        اقدام‌کننده_یا_طرف_پیگیری: c.actorName,
        جزئیات_یا_تغییر: `${c.previousValue || '—'} -> ${c.newValue || '—'}`,
        اقدام_بعدی_یا_توضیحات: c.note || '',
      });
    });

    if (rows.length === 0) {
      rows.push({
        شماره_فاکتور: inv.invoiceNumber,
        نوع_رکورد: 'خلاصه فاکتور',
        تاریخ_شمسی: formatShamsiDisplay(inv.issueDate),
        مرحله_یا_نوع: INVOICE_STAGE_LABEL_MAP[inv.followUpStage || 'issued'],
        اقدام‌کننده_یا_طرف_پیگیری: getLookupTitle(inv.institutionId),
        جزئیات_یا_تغییر: `مبلغ کل: ${formatRial(inv.amountRial)} · مانده: ${formatRial(inv.remainingBalance)}`,
        اقدام_بعدی_یا_توضیحات: inv.followUpNotes || '',
      });
    }

    exportRowsToExcel(rows, `تفصیلی_${inv.invoiceNumber}`, `Jaraqeh_Invoice_${inv.invoiceNumber}`);
  };

  const activeStageIndex = selectedInvoice
    ? INVOICE_FOLLOWUP_STAGES.findIndex((s) => s.key === (selectedInvoice.followUpStage || 'issued'))
    : 0;

  return (
    <div className="space-y-5">
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">جمع کل فاکتورهای ثبت‌شده</p>
          <p className="text-lg font-bold text-[#0F2942] tabular-nums mt-2">{formatCompactRial(totals.amount)}</p>
          <p className="text-[11px] text-slate-400 mt-1">{toPersianDigits(invoices.length)} فاکتور فعال در سامانه</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">مجموع پیش‌پرداخت و وصولی</p>
          <p className="text-lg font-bold text-teal-700 tabular-nums mt-2">{formatCompactRial(totals.paid)}</p>
          <p className="text-[11px] text-slate-400 mt-1">{toPersianDigits(invoicePayments.length)} تراکنش پرداخت ثبت‌شده</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">مانده حساب‌های باز</p>
          <p className="text-lg font-bold text-[#0F2942] tabular-nums mt-2">{formatCompactRial(totals.remaining)}</p>
          <p className="text-[11px] text-slate-400 mt-1">محاسبه خودکار از مجموع اقساط و تسویه‌ها</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">فاکتورهای معوق نیازمند پیگیری</p>
          <p className="text-lg font-bold text-red-700 tabular-nums mt-2">{toPersianDigits(totals.overdueCount)} مورد</p>
          <p className="text-[11px] text-slate-400 mt-1">متصل به مرکز یادآور داشبورد</p>
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'همه فاکتورها'],
                ['unpaid', 'پرداخت‌نشده'],
                ['partial', 'پرداخت جزئی'],
                ['overdue', 'معوق'],
                ['paid', 'تسویه‌شده'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === val ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as 'all' | InvoiceFollowUpStage)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="all">همه مراحل پیگیری</option>
            {INVOICE_FOLLOWUP_STAGES.map((st) => (
              <option key={st.key} value={st.key}>
                مرحله: {st.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
            اکسل مالی
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#0F2942]" />
            PDF مالی
          </button>
          {canManageFinance && (
            <button
              type="button"
              onClick={openCreateInvoice}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              ثبت فاکتور جدید
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Invoices List + Detailed Follow-ups / Payments / Change History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
              <Wallet className="w-4 h-4 text-teal-700" />
              فهرست فاکتورها
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">{toPersianDigits(filteredInvoices.length)} مورد</span>
          </div>
          <div className="divide-y divide-slate-100 max-h-[780px] overflow-y-auto">
            {filteredInvoices.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-10">فاکتوری با این فیلتر یافت نشد.</p>
            ) : (
              filteredInvoices.map((inv) => {
                const isSelected = selectedInvoice?.id === inv.id;
                const stageLabel = INVOICE_STAGE_LABEL_MAP[inv.followUpStage || 'issued'];
                const followUpCount = (inv.followUps || []).length;
                return (
                  <div
                    key={inv.id}
                    onClick={() => {
                      setSelectedInvoiceId(inv.id);
                      setFuStage(inv.followUpStage || 'under_review');
                    }}
                    className={`p-4 cursor-pointer transition-colors ${
                      isSelected ? 'bg-teal-50/60 border-r-2 border-teal-600' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="mono-num font-bold text-[#0F2942]">{inv.invoiceNumber}</span>
                          <span className="text-slate-300">·</span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-[#0F2942] text-[10px] font-medium">
                            {stageLabel}
                          </span>
                          {inv.reminderDate && inv.remainingBalance > 0 && (
                            <span className="inline-flex items-center gap-1 text-amber-700 text-[10px]">
                              <BellRing className="w-3 h-3" />
                              {formatShamsiDisplay(inv.reminderDate)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-slate-900 truncate">{inv.invoiceDescription}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {getLookupTitle(inv.institutionId)} · {getProjectTitle(inv.projectId)}
                        </p>
                      </div>
                      <div className="text-left shrink-0 space-y-1">
                        <p className="text-xs font-bold text-[#0F2942] tabular-nums">{formatCompactRial(inv.amountRial)}</p>
                        <p
                          className={`text-[11px] font-semibold ${
                            inv.paymentStatus === 'paid'
                              ? 'text-emerald-700'
                              : inv.paymentStatus === 'overdue'
                                ? 'text-red-700'
                                : inv.paymentStatus === 'partial'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                          }`}
                        >
                          {PAYMENT_STATUS_LABEL[inv.paymentStatus] || inv.paymentStatus}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                      <span>{toPersianDigits(followUpCount)} پیگیری ثبت‌شده</span>
                      <span className="font-semibold text-[#0F2942]">
                        مانده: {formatCompactRial(inv.remainingBalance)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Left Detailed Panel: Stage Progress + Follow-ups + Payments + Change Log + Detailed Reports */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          {selectedInvoice ? (
            <>
              {/* Header + Detailed Report Buttons */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
                      <FileText className="w-4 h-4 text-teal-700" />
                      پرونده فاکتور {selectedInvoice.invoiceNumber}
                    </h3>
                    <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold">
                      مرحله: {INVOICE_STAGE_LABEL_MAP[selectedInvoice.followUpStage || 'issued']}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 font-medium">{selectedInvoice.invoiceDescription}</p>
                  <p className="text-[11px] text-slate-500">
                    شماره نامه: {selectedInvoice.letterNumber || '—'} · سررسید:{' '}
                    {formatShamsiDisplay(selectedInvoice.actionDate)}
                    {selectedInvoice.contractId ? ` · قرارداد: ${getContractTitle(selectedInvoice.contractId)}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleExportDetailedInvoicePdf}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-[#0F2942] text-white rounded-lg hover:bg-[#173A5C] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    گزارش تفصیلی PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleExportDetailedInvoiceExcel}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-white border border-slate-200 text-[#0F2942] rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
                    گزارش تفصیلی اکسل
                  </button>
                  {canManageFinance && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditInvoice(selectedInvoice)}
                        className="p-1.5 text-slate-500 hover:text-teal-700 border border-slate-200 rounded-lg cursor-pointer"
                        title="ویرایش مشخصات فاکتور"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteInvoice(selectedInvoice.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 border border-slate-200 rounded-lg cursor-pointer"
                        title="حذف فاکتور"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Financial Summary */}
              <div className="grid grid-cols-3 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <div>
                  <span className="text-slate-500 block">مبلغ فاکتور</span>
                  <span className="font-bold text-[#0F2942] tabular-nums">
                    {formatCompactRial(selectedInvoice.amountRial)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">جمع پرداختی</span>
                  <span className="font-bold text-teal-700 tabular-nums">
                    {formatCompactRial(selectedInvoice.totalPrepayment)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">مانده حساب</span>
                  <span className="font-bold text-red-700 tabular-nums">
                    {formatCompactRial(selectedInvoice.remainingBalance)}
                  </span>
                </div>
              </div>

              {/* Interactive Follow-Up Stages Stepper */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold text-[#0F2942]">مراحل پیشرفت و پیگیری فاکتور</span>
                  {canManageFinance && <span>برای تغییر مرحله روی گام مورد نظر کلیک کنید</span>}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
                  {INVOICE_FOLLOWUP_STAGES.map((stage, idx) => {
                    const isCurrent = (selectedInvoice.followUpStage || 'issued') === stage.key;
                    const isPassed = idx < activeStageIndex;
                    return (
                      <button
                        key={stage.key}
                        type="button"
                        disabled={!canManageFinance}
                        onClick={() => void handleQuickStageChange(stage.key)}
                        className={`px-2 py-2 rounded-lg border text-[11px] font-medium text-center transition-colors ${
                          isCurrent
                            ? 'bg-[#0F2942] border-[#0F2942] text-white'
                            : isPassed
                              ? 'bg-teal-50 border-teal-200 text-teal-800'
                              : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                        } ${canManageFinance ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        <div className="flex items-center justify-center gap-1">
                          {isPassed && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                          <span className="truncate">{stage.label}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Detail Sub-Tabs */}
              <div className="flex items-center p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setDetailTab('followups')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
                    detailTab === 'followups' ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  پیگیری‌ها ({toPersianDigits(selectedFollowUps.length)})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('payments')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
                    detailTab === 'payments' ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  مراحل پرداخت ({toPersianDigits(selectedPayments.length)})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('history')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
                    detailTab === 'history' ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  روند تغییرات ({toPersianDigits(selectedChangeLogs.length)})
                </button>
              </div>

              {/* TAB 1: FOLLOW-UPS & STAGES */}
              {detailTab === 'followups' && (
                <div className="space-y-4">
                  {canManageFinance && (
                    <form
                      onSubmit={handleAddFollowUp}
                      className="space-y-3 p-4 border border-slate-200 rounded-lg bg-slate-50/50 text-xs"
                    >
                      <p className="font-bold text-[#0F2942] flex items-center gap-1.5">
                        <PhoneCall className="w-3.5 h-3.5 text-teal-600" />
                        ثبت پیگیری جدید و به‌روزرسانی مرحله
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-slate-600 mb-1">مرحله پیگیری</label>
                          <select
                            value={fuStage}
                            onChange={(e) => setFuStage(e.target.value as InvoiceFollowUpStage)}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                          >
                            {INVOICE_FOLLOWUP_STAGES.map((st) => (
                              <option key={st.key} value={st.key}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-slate-600 mb-1">روش پیگیری</label>
                          <select
                            value={fuChannel}
                            onChange={(e) => setFuChannel(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                          >
                            {FOLLOWUP_CHANNELS.map((ch) => (
                              <option key={ch} value={ch}>
                                {ch}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-slate-600 mb-1">طرف پیگیری (نام و سمت)</label>
                          <input
                            type="text"
                            value={fuContact}
                            onChange={(e) => setFuContact(e.target.value)}
                            placeholder="مثلاً: خانم کریمی - امور مالی کارفرما"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                        <ShamsiDateInput label="تاریخ پیگیری (شمسی)" value={fuDate} onChange={setFuDate} />
                      </div>
                      <div>
                        <label className="block text-slate-600 mb-1">شرح پیگیری انجام‌شده و نتیجه *</label>
                        <textarea
                          rows={2}
                          required
                          value={fuSummary}
                          onChange={(e) => setFuSummary(e.target.value)}
                          placeholder="نتیجه تماس، مکاتبه یا بررسی مالی را ثبت کنید..."
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-slate-600 mb-1">اقدام بعدی</label>
                          <input
                            type="text"
                            value={fuNextAction}
                            onChange={(e) => setFuNextAction(e.target.value)}
                            placeholder="مثلاً: دریافت تاییدیه خزانه‌داری"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                        <ShamsiDateInput
                          label="تاریخ پیگیری / یادآور بعدی"
                          value={fuNextDate}
                          onChange={setFuNextDate}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={fuSaving}
                        className="w-full py-2 text-xs font-medium bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-lg disabled:opacity-60 cursor-pointer"
                      >
                        {fuSaving ? 'در حال ثبت...' : 'ثبت پیگیری و ذخیره در تاریخچه تغییرات'}
                      </button>
                    </form>
                  )}

                  <div className="space-y-2.5">
                    {selectedFollowUps.length === 0 ? (
                      <p className="text-xs text-slate-400 py-6 text-center">
                        هنوز پیگیری ثبت نشده است.
                      </p>
                    ) : (
                      selectedFollowUps.map((fu) => (
                        <div key={fu.id} className="p-3.5 border border-slate-200 rounded-lg space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-semibold text-[11px]">
                                {INVOICE_STAGE_LABEL_MAP[fu.stage] || fu.stage}
                              </span>
                              <span className="text-slate-500">{fu.channel}</span>
                              {fu.contactPerson && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-slate-700 font-medium">{fu.contactPerson}</span>
                                </>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              {fu.dateShamsi} · {fu.recordedByName}
                            </span>
                          </div>
                          <p className="text-slate-800 leading-relaxed">{fu.summary}</p>
                          {(fu.nextAction || fu.nextFollowUpDate) && (
                            <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between text-[11px] text-amber-800">
                              <span>اقدام بعدی: {fu.nextAction || 'پیگیری مجدد'}</span>
                              {fu.nextFollowUpDate && (
                                <span className="tabular-nums">
                                  سررسید بعدی: {formatShamsiDisplay(fu.nextFollowUpDate)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: STAGED PAYMENTS */}
              {detailTab === 'payments' && (
                <div className="space-y-4">
                  {canManageFinance && (
                    <form
                      onSubmit={handleAddPayment}
                      className="space-y-3 p-4 border border-slate-200 rounded-lg bg-slate-50/40 text-xs"
                    >
                      <p className="font-bold text-[#0F2942]">ثبت پرداخت جدید</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-slate-600 mb-1">مبلغ پرداخت (ریال)</label>
                          <input
                            type="number"
                            min={1}
                            required
                            value={payAmount}
                            onChange={(e) => setPayAmount(e.target.value)}
                            placeholder="مثلاً 500000000"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg mono-num"
                          />
                        </div>
                        <ShamsiDateInput label="تاریخ پرداخت (شمسی)" value={payDate} onChange={setPayDate} />
                        <div>
                          <label className="block text-slate-600 mb-1">نوع پرداخت</label>
                          <select
                            value={payType}
                            onChange={(e) => setPayType(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                          >
                            <option value="پیش‌پرداخت">پیش‌پرداخت</option>
                            <option value="پیش‌پرداخت / قسط">پرداخت مرحله‌ای / قسط</option>
                            <option value="تسویه نهایی">تسویه نهایی</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-slate-600 mb-1">شماره پیگیری / ارجاع</label>
                          <input
                            type="text"
                            value={payRef}
                            onChange={(e) => setPayRef(e.target.value)}
                            placeholder="SHB-..."
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg mono-num"
                          />
                        </div>
                      </div>
                      <input
                        type="text"
                        value={payNotes}
                        onChange={(e) => setPayNotes(e.target.value)}
                        placeholder="توضیحات حواله یا چک..."
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                      />
                      <button
                        type="submit"
                        className="w-full py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#173A5C] text-white rounded-lg cursor-pointer"
                      >
                        ثبت پرداخت و به‌روزرسانی خودکار مانده
                      </button>
                    </form>
                  )}

                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-[#0F2942]">
                      سوابق پرداخت‌های ثبت‌شده ({toPersianDigits(selectedPayments.length)})
                    </h4>
                    {selectedPayments.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">
                        هنوز پرداختی برای این فاکتور ثبت نشده است.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                        {selectedPayments.map((p) => (
                          <div key={p.id} className="p-3 flex items-center justify-between text-xs">
                            <div>
                              <div className="font-semibold text-teal-800 tabular-nums">
                                {formatRial(p.paymentAmountRial)}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {p.paymentType} · تاریخ {formatShamsiDisplay(p.paymentDate)} · پیگیری{' '}
                                {p.referenceNumber}
                              </div>
                              {p.notes && <p className="text-[11px] text-slate-400 mt-0.5">{p.notes}</p>}
                            </div>
                            {canManageFinance && (
                              <button
                                type="button"
                                onClick={() => void deleteInvoicePayment(p.id, selectedInvoice.id)}
                                className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: CHANGE HISTORY / AUDIT TRAIL */}
              {detailTab === 'history' && (
                <div className="space-y-2.5">
                  {selectedChangeLogs.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      هنوز تغییری در تاریخچه این فاکتور ثبت نشده است.
                    </p>
                  ) : (
                    selectedChangeLogs.map((log) => (
                      <div key={log.id} className="p-3.5 border border-slate-200 rounded-lg text-xs space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#0F2942]">{log.fieldLabel}</span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {log.dateShamsi} · ساعت {toPersianDigits(log.time)} · {log.actorName}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            {log.previousValue || '—'}
                          </span>
                          <ArrowLeft className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-semibold">
                            {log.newValue || '—'}
                          </span>
                        </div>
                        {log.note && <p className="text-[11px] text-slate-500">{log.note}</p>}
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-slate-500 text-center py-10">
              یک فاکتور را از فهرست سمت راست انتخاب کنید.
            </p>
          )}
        </div>
      </div>

      {/* Create / Edit Invoice Modal */}
      {invModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setInvModalOpen(false)}
        >
          <form
            onSubmit={handleSaveInvoice}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F2942]">
                {invForm.id ? `ویرایش فاکتور ${invForm.invoiceNumber}` : 'ثبت فاکتور جدید'}
              </h3>
              <button
                type="button"
                onClick={() => setInvModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block font-medium text-slate-600 mb-1">شماره فاکتور (یکتا)</label>
                <input
                  type="text"
                  required
                  value={invForm.invoiceNumber || ''}
                  onChange={(e) => setInvForm({ ...invForm, invoiceNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">مبلغ کل (ریال) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={invForm.amountRial || ''}
                  onChange={(e) => setInvForm({ ...invForm, amountRial: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-600 mb-1">شرح فاکتور *</label>
                <input
                  type="text"
                  required
                  value={invForm.invoiceDescription || ''}
                  onChange={(e) => setInvForm({ ...invForm, invoiceDescription: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">مرحله پیگیری</label>
                <select
                  value={invForm.followUpStage || 'issued'}
                  onChange={(e) =>
                    setInvForm({ ...invForm, followUpStage: e.target.value as InvoiceFollowUpStage })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {INVOICE_FOLLOWUP_STAGES.map((st) => (
                    <option key={st.key} value={st.key}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">شماره نامه ارسالی</label>
                <input
                  type="text"
                  value={invForm.letterNumber || ''}
                  onChange={(e) => setInvForm({ ...invForm, letterNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <ShamsiDateInput
                label="تاریخ صدور (شمسی)"
                value={invForm.issueDate || todayGregorian()}
                onChange={(v) => setInvForm({ ...invForm, issueDate: v })}
              />
              <ShamsiDateInput
                label="تاریخ سررسید اقدام"
                value={invForm.actionDate || todayGregorian()}
                onChange={(v) => setInvForm({ ...invForm, actionDate: v })}
              />
              <ShamsiDateInput
                label="تاریخ یادآور پرداخت"
                value={invForm.reminderDate || todayGregorian()}
                onChange={(v) => setInvForm({ ...invForm, reminderDate: v })}
              />
              <div>
                <label className="block font-medium text-slate-600 mb-1">موسسه کارفرما</label>
                <select
                  value={invForm.institutionId || ''}
                  onChange={(e) => setInvForm({ ...invForm, institutionId: e.target.value })}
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
                <label className="block font-medium text-slate-600 mb-1">پروژه مرتبط</label>
                <select
                  value={invForm.projectId || ''}
                  onChange={(e) => setInvForm({ ...invForm, projectId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">قرارداد مرتبط (اختیاری)</label>
                <select
                  value={invForm.contractId || ''}
                  onChange={(e) => setInvForm({ ...invForm, contractId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  <option value="">بدون قرارداد</option>
                  {contracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.contractCode} - {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-600 mb-1">یادداشت‌های پیگیری مالی</label>
                <textarea
                  rows={2}
                  value={invForm.followUpNotes || ''}
                  onChange={(e) => setInvForm({ ...invForm, followUpNotes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setInvModalOpen(false)}
                className="px-4 py-2 text-xs text-slate-600 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-medium bg-[#0D9488] text-white rounded-lg hover:bg-[#0F766E] cursor-pointer"
              >
                ذخیره فاکتور
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
