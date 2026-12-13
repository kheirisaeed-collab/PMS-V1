import { toJalaali, toGregorian, isValidJalaaliDate } from 'jalaali-js';

export const PERSIAN_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export function toPersianDigits(input: string | number | undefined | null): string {
  if (input === undefined || input === null) return '';
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(input).replace(/\d/g, (d) => persianDigits[Number(d)]);
}

export function toEnglishDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function gregorianToShamsi(gregorianStr?: string | null): string {
  if (!gregorianStr) return '—';
  const clean = toEnglishDigits(gregorianStr).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(clean);
  if (!match) return gregorianStr;
  const gy = Number(match[1]);
  const gm = Number(match[2]);
  const gd = Number(match[3]);
  if (gy < 1900 || gm < 1 || gm > 12 || gd < 1 || gd > 31) return gregorianStr;
  const { jy, jm, jd } = toJalaali(gy, gm, gd);
  const mm = String(jm).padStart(2, '0');
  const dd = String(jd).padStart(2, '0');
  return `${jy}/${mm}/${dd}`;
}

export function shamsiToGregorian(shamsiStr?: string | null): string {
  if (!shamsiStr) return todayGregorian();
  const clean = toEnglishDigits(shamsiStr).trim();
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec(clean);
  if (!match) return todayGregorian();
  const jy = Number(match[1]);
  const jm = Number(match[2]);
  const jd = Number(match[3]);
  if (!isValidJalaaliDate(jy, jm, jd)) return todayGregorian();
  const { gy, gm, gd } = toGregorian(jy, jm, jd);
  return `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

export function todayGregorian(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayShamsi(): string {
  return gregorianToShamsi(todayGregorian());
}

export function formatShamsiDisplay(gregorianOrShamsi?: string | null): string {
  if (!gregorianOrShamsi) return '—';
  if (/^\d{4}-\d{2}-\d{2}/.test(gregorianOrShamsi)) {
    return toPersianDigits(gregorianToShamsi(gregorianOrShamsi));
  }
  return toPersianDigits(gregorianOrShamsi);
}

export function formatShamsiLong(gregorianStr?: string | null): string {
  if (!gregorianStr) return '—';
  const shamsi = gregorianToShamsi(gregorianStr);
  const parts = shamsi.split('/');
  if (parts.length !== 3) return toPersianDigits(shamsi);
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthName = PERSIAN_MONTHS[monthIdx] || parts[1];
  return toPersianDigits(`${day} ${monthName} ${year}`);
}

export function computeDuration(startTime?: string, endTime?: string): {
  durationFormatted: string;
  durationHours: number;
} {
  if (!startTime || !endTime) {
    return { durationFormatted: '00:00', durationHours: 0 };
  }
  const [sh, sm] = toEnglishDigits(startTime).split(':').map(Number);
  const [eh, em] = toEnglishDigits(endTime).split(':').map(Number);
  if (Number.isNaN(sh) || Number.isNaN(sm) || Number.isNaN(eh) || Number.isNaN(em)) {
    return { durationFormatted: '00:00', durationHours: 0 };
  }
  let diffMins = eh * 60 + em - (sh * 60 + sm);
  if (diffMins < 0) diffMins += 24 * 60;
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  const formatted = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  const decimalHours = Math.round((diffMins / 60) * 100) / 100;
  return { durationFormatted: formatted, durationHours: decimalHours };
}

export function computePendingDays(
  gregorianDate: string,
  completedDate: string | undefined | null,
  isClosed: boolean
): number {
  if (!gregorianDate) return 0;
  const start = new Date(`${gregorianDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 0;
  const endRef =
    isClosed && completedDate
      ? new Date(`${completedDate}T00:00:00`)
      : isClosed
        ? start
        : new Date(`${todayGregorian()}T00:00:00`);
  const diffMs = endRef.getTime() - start.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function formatRial(amount: number | undefined | null): string {
  const num = Number(amount || 0);
  return `${toPersianDigits(num.toLocaleString('en-US'))} ریال`;
}

export function formatCompactRial(amount: number | undefined | null): string {
  const num = Number(amount || 0);
  if (num >= 1_000_000_000) {
    return `${toPersianDigits((num / 1_000_000_000).toFixed(1))} میلیارد ریال`;
  }
  if (num >= 1_000_000) {
    return `${toPersianDigits((num / 1_000_000).toFixed(0))} میلیون ریال`;
  }
  return formatRial(num);
}

export function daysBetween(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00`);
  const e = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 0;
  return Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
}

export function addDaysGregorian(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return todayGregorian();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
