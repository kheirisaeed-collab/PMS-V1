import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  LogIn,
  Building2,
  Layers,
  BarChart3,
  CalendarCheck,
  User,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  CheckCircle2,
} from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatShamsiLong, todayGregorian } from '../utils/jalali';

export const LoginPage: React.FC = () => {
  const { loginWithCredentials, claimInitialAdmin } = useWorkspace();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loadingCreds, setLoadingCreds] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  // First-run admin password setup when ADMIN_PASSCODE is not set in env
  const [adminConfigured, setAdminConfigured] = useState<boolean>(true);
  const [showInitialSetup, setShowInitialSetup] = useState<boolean>(false);
  const [setupDisplayName, setSetupDisplayName] = useState('مدیر سامانه جرقه');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [loadingSetup, setLoadingSetup] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setAdminConfigured(Boolean(data.adminConfigured));
      })
      .catch(() => {
        // Ignore transient status fetch failure
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCredentialLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!username.trim() || !password) {
      setError('لطفاً نام کاربری و رمز عبور خود را وارد کنید.');
      return;
    }
    setLoadingCreds(true);
    try {
      const result = await loginWithCredentials(username.trim(), password);
      if (!result.ok) {
        setError(result.error || 'نام کاربری یا رمز عبور نادرست است.');
      }
    } finally {
      setLoadingCreds(false);
    }
  };

  const handleInitialAdminClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (setupPassword.length < 8) {
      setError('رمز عبور مدیر سیستم باید حداقل ۸ کاراکتر باشد.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setError('رمز عبور و تکرار آن یکسان نیستند.');
      return;
    }
    setLoadingSetup(true);
    try {
      const result = await claimInitialAdmin(setupPassword, setupDisplayName.trim() || undefined);
      if (!result.ok) {
        setError(result.error || 'خطا در ثبت رمز عبور اولیه مدیر سیستم.');
      } else {
        setInfo('حساب مدیر سیستم (admin) با موفقیت فعال شد.');
      }
    } finally {
      setLoadingSetup(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setInfo(null);
    setLoadingGoogle(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ورود با خطا مواجه شد.';
      if (msg.includes('popup-closed-by-user')) {
        setError('پنجره احراز هویت بسته شد. لطفاً مجدداً تلاش کنید.');
      } else {
        setError('امکان برقراری احراز هویت وجود نداشت. لطفاً دسترسی پاپ‌آپ مرورگر را بررسی کنید.');
      }
    } finally {
      setLoadingGoogle(false);
    }
  };

  const busy = loadingCreds || loadingGoogle || loadingSetup;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row" dir="rtl">
      {/* Right Panel: Persian Executive Dual Login Form */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-8 lg:p-12 bg-white border-l border-slate-200">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#0F2942] text-white flex items-center justify-center font-bold text-lg">
              ج
            </div>
            <div>
              <h1 className="text-base font-bold text-[#0F2942] whitespace-nowrap">سامانه مدیریت جرقه</h1>
              <p className="text-xs text-slate-500">مدیریت یکپارچه پروژه، وظایف، مالی و همایش‌ها</p>
            </div>
          </div>
          <span className="text-xs text-slate-500 tabular-nums hidden sm:inline">
            {formatShamsiLong(todayGregorian())}
          </span>
        </div>

        <div className="max-w-md w-full mx-auto my-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-teal-700">درگاه احراز هویت سازمانی</p>
            <h2 className="text-2xl font-bold text-[#0F2942] leading-snug">
              ورود به میز کار سامانه مدیریت جرقه
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              با نام کاربری و رمز عبور تعریف‌شده در سازمان یا از طریق حساب گوگل وارد شوید. سطح دسترسی و ارجاعات شما متناسب با نقشتان اعمال می‌شود.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
              {error}
            </div>
          )}

          {info && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{info}</span>
            </div>
          )}

          {!showInitialSetup ? (
            <form onSubmit={handleCredentialLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">نام کاربری</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    dir="ltr"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="username"
                    disabled={busy}
                    className="w-full pr-9 pl-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600 text-left"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">رمز عبور</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={busy}
                    className="w-full pr-9 pl-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600 text-left"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-[#0F2942] hover:bg-[#173A5C] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{loadingCreds ? 'در حال بررسی اطلاعات...' : 'ورود با نام کاربری و رمز عبور'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleInitialAdminClaim} className="space-y-3.5 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F2942]">
                  <KeyRound className="w-4 h-4 text-teal-600" />
                  <span>تعریف رمز عبور اولیه مدیر کل (admin)</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowInitialSetup(false);
                    setError(null);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  بازگشت به ورود
                </button>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                این مرحله فقط یک‌بار برای فعال‌سازی حساب مدیر سیستم با نام کاربری <span className="font-mono font-semibold">admin</span> انجام می‌شود.
              </p>
              <div>
                <label className="block text-xs text-slate-700 mb-1">نام نمایشی مدیر</label>
                <input
                  type="text"
                  value={setupDisplayName}
                  onChange={(e) => setSetupDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-700 mb-1">رمز عبور (حداقل ۸ کاراکتر)</label>
                <input
                  type="password"
                  dir="ltr"
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-left"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-700 mb-1">تکرار رمز عبور</label>
                <input
                  type="password"
                  dir="ltr"
                  value={setupConfirm}
                  onChange={(e) => setSetupConfirm(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-left"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loadingSetup ? 'در حال ثبت...' : 'فعال‌سازی حساب مدیر سیستم و ورود'}
              </button>
            </form>
          )}

          {!adminConfigured && !showInitialSetup && (
            <div className="p-3 rounded-lg bg-teal-50/70 border border-teal-200 flex items-center justify-between gap-3">
              <div className="text-xs text-teal-900">
                حساب مدیر سیستم با نام کاربری <span className="font-mono font-bold">admin</span> هنوز رمز عبور ندارد.
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowInitialSetup(true);
                  setError(null);
                }}
                className="shrink-0 px-3 py-1.5 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 cursor-pointer"
              >
                راه‌اندازی اولیه
              </button>
            </div>
          )}

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white px-3 text-slate-400">یا ورود از طریق درگاه گوگل</span>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleLogin}
            className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-[#0F2942] text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            <span>{loadingGoogle ? 'در حال اتصال به گوگل...' : 'ورود امن با حساب کاربری گوگل'}</span>
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-500 justify-center">
            <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
            <span>کنترل دسترسی مبتنی بر نقش · سلسله‌مراتب ارجاع وظایف · تقویم شمسی</span>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-5 border-t border-slate-200">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Layers className="w-3.5 h-3.5 text-teal-600" />
                <span>یکپارچگی عملیاتی و مالی</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                مدیریت وظایف و زیر‌وظایف، فاکتورها و مراحل پیگیری، قراردادها و اطلاعات پایه
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <BarChart3 className="w-3.5 h-3.5 text-teal-600" />
                <span>گزارش تحلیلی و گانت</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                نمودارهای روند پیشرفت، برد کانبان، گانت شمسی و گزارش تفصیلی اکسل و PDF
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-100 pt-4">
          <span>سامانه مدیریت جرقه</span>
          <span>پشتیبانی کامل زبان فارسی و تاریخ شمسی</span>
        </div>
      </div>

      {/* Left Panel: Bespoke Architectural Executive Visual */}
      <div className="hidden lg:flex lg:w-[46%] relative bg-[#0F2942] overflow-hidden flex-col justify-between p-12 text-white">
        {!imgFailed ? (
          <img
            src="/src/assets/images/login_executive_visual_1797192524190.jpg"
            alt="نمای معماری مدرن اداری سامانه مدیریت جرقه"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0F2942] via-[#133856] to-[#0D5C63]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F2942] via-[#0F2942]/65 to-[#0F2942]/30" />

        <div className="relative z-10 flex items-center gap-2 text-xs text-teal-300 font-medium">
          <Building2 className="w-4 h-4" />
          <span>پلتفرم جامع راهبری پروژه‌ها، مالی و رویدادهای سامانه جرقه</span>
        </div>

        <div className="relative z-10 space-y-6 max-w-lg">
          <h3 className="text-3xl font-bold leading-snug text-white">
            شفافیت لحظه‌ای از ارجاع اولین وظیفه تا پیگیری و تسویه نهایی قراردادها
          </h3>
          <p className="text-sm text-slate-200 leading-relaxed">
            تمامی واحدهای سازمان در یک محیط منسجم: کنترل دقیق سطوح دسترسی و ارجاعات، رصد مرحله‌به‌مرحله پیگیری فاکتورها، تاییدیه چندمرحله‌ای مستندات و تبدیل مستقیم مصوبات جلسات به وظیفه.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/15">
            <div>
              <p className="text-xl font-bold text-teal-300">نقش‌محور</p>
              <p className="text-xs text-slate-300 mt-1">دسترسی و ارجاع سطح‌به‌سطح</p>
            </div>
            <div>
              <p className="text-xl font-bold text-teal-300">تفصیلی</p>
              <p className="text-xs text-slate-300 mt-1">روند تغییرات و پیگیری مالی</p>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-teal-300">
                <CalendarCheck className="w-5 h-5" />
                <span className="text-xl font-bold">شمسی</span>
              </div>
              <p className="text-xs text-slate-300 mt-1">تقویم و محاسبه خودکار</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
