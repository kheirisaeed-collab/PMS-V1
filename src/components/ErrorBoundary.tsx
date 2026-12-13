import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'خطای غیرمنتظره در نمایش رابط کاربری رخ داد.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6" dir="rtl">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 space-y-5">
            <div className="flex items-center gap-3 text-red-700">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-bold">خطا در پردازش سامانه</h1>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              هنگام دریافت یا پردازش اطلاعات خطایی رخ داد. می‌توانید صفحه را مجدداً بارگذاری کنید.
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-500 mono-num break-all">
              {this.state.errorMessage.slice(0, 320)}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F2942] text-white text-sm font-medium rounded-lg hover:bg-[#173A5C] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              بارگذاری مجدد سامانه
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
