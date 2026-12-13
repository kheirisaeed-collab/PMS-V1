import React, { useState } from 'react';
import { Send, Shield, Code2, Download, Copy, Check, RefreshCw } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ROLE_LABELS, type UserRole } from '../types/models';
import { DJANGO_MODELS_PY, SERVER_DEPLOY_SH, NGINX_SYSTEMD_CONFIG } from '../data/djangoDockerBundle';

export const SettingsView: React.FC = () => {
  const {
    allProfiles,
    profile,
    systemSettings,
    getLookupList,
    updateUserRole,
    saveTelegramSettings,
    reseedWorkspace,
    getAuthHeader,
    hasPermission,
    showToast,
  } = useWorkspace();

  const canManageSettings = hasPermission('manage_settings');

  const [chatId, setChatId] = useState(systemSettings?.telegramChatId || '');
  const [testBotToken, setTestBotToken] = useState('');
  const [testMessage, setTestMessage] = useState(
    'پیام آزمایشی از سامانه مدیریت جرقه: اتصال ربات تلگرام و یادآورهای خودکار فعال شد.'
  );
  const [tgEnabled, setTgEnabled] = useState(systemSettings?.telegramEnabled ?? false);
  const [notifyTasks, setNotifyTasks] = useState(systemSettings?.telegramNotifyTasks ?? true);
  const [notifyPayments, setNotifyPayments] = useState(systemSettings?.telegramNotifyPayments ?? true);
  const [notifyChecklists, setNotifyChecklists] = useState(systemSettings?.telegramNotifyChecklists ?? true);
  const [testingTg, setTestingTg] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [codeTab, setCodeTab] = useState<'deploy' | 'nginx' | 'models'>('deploy');
  const [copied, setCopied] = useState(false);

  const units = getLookupList('lkp_InternalUnits');

  const handleSaveTelegram = async () => {
    await saveTelegramSettings({
      telegramEnabled: tgEnabled,
      telegramChatId: chatId.trim(),
      telegramNotifyTasks: notifyTasks,
      telegramNotifyPayments: notifyPayments,
      telegramNotifyChecklists: notifyChecklists,
    });
  };

  const handleTestTelegram = async () => {
    setTestingTg(true);
    setTestFeedback(null);
    try {
      const authHeaders = await getAuthHeader();
      const res = await fetch('/api/telegram/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          botToken: testBotToken.trim(),
          chatId: chatId.trim(),
          message: testMessage.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; detail?: string; error?: string };
      if (res.ok && data.ok) {
        const msg = data.detail || 'پیام آزمایشی با موفقیت به تلگرام ارسال شد.';
        setTestFeedback({ ok: true, text: msg });
        if (canManageSettings) {
          await saveTelegramSettings({ lastTestResult: msg, telegramChatId: chatId.trim() });
        }
      } else {
        setTestFeedback({ ok: false, text: data.error || 'ارسال پیام آزمایشی ناموفق بود.' });
      }
    } catch {
      setTestFeedback({ ok: false, text: 'خطا در ارتباط با مسیر سرور تست تلگرام.' });
    } finally {
      setTestingTg(false);
    }
  };

  const activeCode =
    codeTab === 'deploy' ? SERVER_DEPLOY_SH : codeTab === 'nginx' ? NGINX_SYSTEMD_CONFIG : DJANGO_MODELS_PY;
  const activeFileName =
    codeTab === 'deploy' ? 'deploy.sh' : codeTab === 'nginx' ? 'nginx-systemd.conf' : 'models.py';

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(activeCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    showToast(`کد ${activeFileName} در حافظه کپی شد.`);
  };

  const handleDownloadCode = () => {
    const blob = new Blob([activeCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Telegram Bot Integration & Notification Rules */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
              <Send className="w-4 h-4 text-teal-700" />
              تنظیمات اتصال تلگرام و یادآورهای خودکار
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              تست واقعی ارسال پیام از طریق مسیر امن سمت سرور (/api/telegram/test) بدون ذخیره توکن محرمانه در مرورگر
            </p>
          </div>
          {canManageSettings && (
            <button
              type="button"
              onClick={() => void reseedWorkspace()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              بازنشانی داده‌های نمونه سامانه
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="space-y-3">
            <div>
              <label className="block font-medium text-slate-600 mb-1">شناسه چت یا گروه تلگرام (Chat ID)</label>
              <input
                type="text"
                dir="ltr"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="مثلاً -100198273645 یا 123456789"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">
                توکن ربات جهت تست لحظه‌ای (اختیاری اگر TELEGRAM_BOT_TOKEN در سرور ست شده باشد)
              </label>
              <input
                type="password"
                dir="ltr"
                value={testBotToken}
                onChange={(e) => setTestBotToken(e.target.value)}
                placeholder="123456789:AAH..."
                className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">متن پیام آزمایشی</label>
              <textarea
                rows={2}
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
            <p className="font-bold text-[#0F2942]">قواعد ارسال اعلان خودکار</p>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={tgEnabled} onChange={(e) => setTgEnabled(e.target.checked)} className="rounded text-teal-600" />
              <span>فعال‌سازی ارسال اعلان‌های تلگرام</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={notifyTasks} onChange={(e) => setNotifyTasks(e.target.checked)} className="rounded text-teal-600" />
              <span>یادآور ارجاع وظایف جدید و وظایف دارای تاخیر</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={notifyPayments} onChange={(e) => setNotifyPayments(e.target.checked)} className="rounded text-teal-600" />
              <span>یادآور سررسید پرداخت فاکتورها و مانده حساب‌ها</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={notifyChecklists} onChange={(e) => setNotifyChecklists(e.target.checked)} className="rounded text-teal-600" />
              <span>یادآور چک‌لیست‌های باز همایش‌ها و تاییدیه‌های اسناد</span>
            </label>

            <div className="pt-3 flex flex-wrap items-center gap-2">
              {canManageSettings && (
                <button
                  type="button"
                  onClick={() => void handleSaveTelegram()}
                  className="px-4 py-2 font-medium bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-lg cursor-pointer"
                >
                  ذخیره تنظیمات
                </button>
              )}
              <button
                type="button"
                disabled={testingTg}
                onClick={() => void handleTestTelegram()}
                className="px-4 py-2 font-medium bg-[#0F2942] hover:bg-[#173A5C] text-white rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {testingTg ? 'در حال ارسال تست...' : 'تست اتصال و ارسال پیام به تلگرام'}
              </button>
            </div>

            {testFeedback && (
              <div
                className={`p-3 rounded-lg border text-xs ${
                  testFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {testFeedback.text}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* RBAC Role Management */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
            <Shield className="w-4 h-4 text-teal-700" />
            مدیریت کاربران و سطوح دسترسی (RBAC)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            تعیین نقش کاربران احراز هویت‌شده (مدیر سیستم، مدیر واحد، امور مالی، کارمند) و انتساب به واحد داخلی
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th className="py-2.5 px-4 text-right">نام کاربر</th>
                <th className="py-2.5 px-4 text-right">ایمیل سازمانی</th>
                <th className="py-2.5 px-4 text-right">واحد داخلی</th>
                <th className="py-2.5 px-4 text-right">نقش و سطح دسترسی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(allProfiles.length > 0 ? allProfiles : profile ? [profile] : []).map((u) => (
                <tr key={u.uid}>
                  <td className="py-3 px-4 font-semibold text-[#0F2942]">{u.displayName}</td>
                  <td className="py-3 px-4 mono-num text-slate-600">{u.email}</td>
                  <td className="py-3 px-4">
                    <select
                      disabled={!canManageSettings}
                      value={u.internalUnitId}
                      onChange={(e) => void updateUserRole(u.uid, u.role, e.target.value)}
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
                    >
                      {units.map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          {unit.title}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      disabled={!canManageSettings}
                      value={u.role}
                      onChange={(e) => void updateUserRole(u.uid, e.target.value as UserRole, u.internalUnitId)}
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
                    >
                      {Object.entries(ROLE_LABELS).map(([roleKey, roleLabel]) => (
                        <option key={roleKey} value={roleKey}>
                          {roleLabel}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Direct Server Deployment (No Docker) & Reference Bundle */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
              <Code2 className="w-4 h-4 text-teal-700" />
              فایل‌های راه‌اندازی مستقیم روی سرور (بدون داکر) و مدل‌های مرجع
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              راهنمای کامل مرحله‌به‌مرحله در فایل DEPLOY_GUIDE.md و اسکریپت نصب خودکار در scripts/deploy.sh در ریشه پروژه ذخیره شده است
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center p-1 bg-slate-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setCodeTab('deploy')}
                className={`px-3 py-1 rounded-md cursor-pointer ${codeTab === 'deploy' ? 'bg-white text-[#0F2942] font-semibold' : 'text-slate-600'}`}
              >
                deploy.sh
              </button>
              <button
                type="button"
                onClick={() => setCodeTab('nginx')}
                className={`px-3 py-1 rounded-md cursor-pointer ${codeTab === 'nginx' ? 'bg-white text-[#0F2942] font-semibold' : 'text-slate-600'}`}
              >
                Nginx / systemd
              </button>
              <button
                type="button"
                onClick={() => setCodeTab('models')}
                className={`px-3 py-1 rounded-md cursor-pointer ${codeTab === 'models' ? 'bg-white text-[#0F2942] font-semibold' : 'text-slate-600'}`}
              >
                models.py
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              کپی
            </button>
            <button
              type="button"
              onClick={handleDownloadCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-lg hover:bg-[#173A5C] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              دانلود
            </button>
          </div>
        </div>
        <pre
          dir="ltr"
          className="p-5 bg-slate-950 text-slate-100 text-xs mono-num overflow-x-auto max-h-[420px] leading-relaxed"
        >
          <code>{activeCode}</code>
        </pre>
      </div>
    </div>
  );
};
