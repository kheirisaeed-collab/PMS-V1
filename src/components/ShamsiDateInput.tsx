import React, { useState } from 'react';
import { Calendar } from 'lucide-react';
import { formatShamsiDisplay, shamsiToGregorian, toEnglishDigits } from '../utils/jalali';

interface ShamsiDateInputProps {
  label?: string;
  value: string; // YYYY-MM-DD (Gregorian canonical)
  onChange: (gregorianDate: string) => void;
  className?: string;
  placeholder?: string;
}

export const ShamsiDateInput: React.FC<ShamsiDateInputProps> = ({
  label,
  value,
  onChange,
  className = '',
  placeholder = '۱۴۰۵/۰۱/۰۱',
}) => {
  const [editingShamsi, setEditingShamsi] = useState(false);
  const [draftShamsi, setDraftShamsi] = useState('');

  const handleOpenShamsi = () => {
    setDraftShamsi(value ? toEnglishDigits(formatShamsiDisplay(value)) : '');
    setEditingShamsi(true);
  };

  const handleCommitShamsi = () => {
    const clean = toEnglishDigits(draftShamsi).trim();
    if (/^\d{4}[/-]\d{1,2}[/-]\d{1,2}$/.test(clean)) {
      onChange(shamsiToGregorian(clean));
    }
    setEditingShamsi(false);
  };

  return (
    <div className={className}>
      {label && <label className="block text-xs font-medium text-slate-600 mb-1.5">{label}</label>}
      <div className="relative flex items-center gap-1.5">
        {editingShamsi ? (
          <input
            type="text"
            dir="ltr"
            autoFocus
            value={draftShamsi}
            onChange={(e) => setDraftShamsi(e.target.value)}
            onBlur={handleCommitShamsi}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCommitShamsi();
              if (e.key === 'Escape') setEditingShamsi(false);
            }}
            placeholder={placeholder}
            className="w-full px-3 py-2 text-xs bg-white border border-teal-500 rounded-lg text-slate-900 mono-num focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={handleOpenShamsi}
            className="flex-1 flex items-center justify-between gap-2 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 hover:border-slate-300 transition-colors text-right"
            title="کلیک برای ویرایش تاریخ شمسی (YYYY/MM/DD)"
          >
            <span className="tabular-nums font-medium">{value ? formatShamsiDisplay(value) : 'انتخاب تاریخ شمسی'}</span>
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>
        )}
        <input
          type="date"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label || 'انتخابگر تقویم'}
          className="w-9 h-[34px] px-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-600 cursor-pointer shrink-0"
          title="انتخاب از تقویم"
        />
      </div>
    </div>
  );
};
