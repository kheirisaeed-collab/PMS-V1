import writeXlsxFile, { type Row, type CellObject } from 'write-excel-file/browser';
import { readSheet } from 'read-excel-file/browser';
import { formatShamsiDisplay, todayShamsi } from './jalali';

export function exportRowsToExcel(
  rows: Record<string, string | number | boolean | null | undefined>[],
  sheetName: string,
  fileNamePrefix: string
): void {
  const keys = rows.length > 0 ? Object.keys(rows[0]) : ['گزارش'];

  const headerRow: Row = keys.map((key): CellObject => ({
    value: key,
    fontWeight: 'bold',
    backgroundColor: '#0F2942',
    textColor: '#FFFFFF',
    align: 'right',
  }));

  const dataRows: Row[] = rows.map((row) =>
    keys.map((key): CellObject => {
      const val = row[key];
      if (typeof val === 'number') {
        return { value: val, type: Number, align: 'right' };
      }
      if (typeof val === 'boolean') {
        return { value: val ? 'بله' : 'خیر', type: String, align: 'right' };
      }
      return { value: val === null || val === undefined ? '' : String(val), type: String, align: 'right' };
    })
  );

  const sheetData: Row[] = [headerRow, ...dataRows];
  const safeDate = todayShamsi().replace(/\//g, '-');
  const fileName = `${fileNamePrefix}_${safeDate}.xlsx`;

  void writeXlsxFile(sheetData, {
    sheet: sheetName.slice(0, 31),
    rightToLeft: true,
    columns: keys.map(() => ({ width: 22 })),
  }).toFile(fileName);
}

export async function parseExcelFile(file: File): Promise<Record<string, unknown>[]> {
  if (file.name.toLowerCase().endsWith('.csv')) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
    return lines.slice(1).map((line) => {
      const values = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        if (h) obj[h] = values[idx] ?? '';
      });
      return obj;
    });
  }

  const sheetRows = await readSheet(file);
  if (!sheetRows || sheetRows.length < 2) return [];

  const headers = sheetRows[0].map((cell) => (cell === null || cell === undefined ? '' : String(cell).trim()));
  const result: Record<string, unknown>[] = [];

  for (let i = 1; i < sheetRows.length; i += 1) {
    const row = sheetRows[i];
    if (!row || row.every((c) => c === null || c === undefined || String(c).trim() === '')) {
      continue;
    }
    const obj: Record<string, unknown> = {};
    headers.forEach((header, idx) => {
      if (!header) return;
      const cell = row[idx];
      if (cell instanceof Date) {
        const y = cell.getFullYear();
        const m = String(cell.getMonth() + 1).padStart(2, '0');
        const d = String(cell.getDate()).padStart(2, '0');
        obj[header] = `${y}-${m}-${d}`;
      } else {
        obj[header] = cell === null || cell === undefined ? '' : cell;
      }
    });
    result.push(obj);
  }

  return result;
}

export function exportHtmlReportAsPdf(title: string, subtitle: string, headers: string[], rows: string[][]): void {
  const printWindow = document.createElement('iframe');
  printWindow.style.position = 'fixed';
  printWindow.style.right = '0';
  printWindow.style.bottom = '0';
  printWindow.style.width = '0';
  printWindow.style.height = '0';
  printWindow.style.border = '0';
  document.body.appendChild(printWindow);

  const escapeHtml = (val: string) =>
    String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const tableHead = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const tableRows = rows
    .map((r) => `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('');

  const html = `<!doctype html>
  <html lang="fa" dir="rtl">
    <head>
      <meta charset="UTF-8" />
      <title>${escapeHtml(title)}</title>
      <link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;600;700&display=swap" rel="stylesheet" />
      <style>
        body { font-family: 'Vazirmatn', Tahoma, sans-serif; direction: rtl; color: #0F172A; padding: 24px; }
        .header { border-bottom: 2px solid #0F2942; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
        .header h1 { margin: 0; font-size: 18px; color: #0F2942; }
        .header p { margin: 4px 0 0; font-size: 12px; color: #475569; }
        .meta { font-size: 11px; color: #475569; text-align: left; }
        table { width: 100%; border-collapse: collapse; font-size: 11px; }
        th { background: #0F2942; color: #FFFFFF; padding: 8px 10px; text-align: right; font-weight: 600; }
        td { border: 1px solid #CBD5E1; padding: 7px 10px; text-align: right; vertical-align: top; }
        tr:nth-child(even) td { background: #F8FAFC; }
        @media print { @page { size: A4 landscape; margin: 10mm; } }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1>${escapeHtml(title)}</h1>
          <p>${escapeHtml(subtitle)}</p>
        </div>
        <div class="meta">تاریخ چاپ: ${escapeHtml(formatShamsiDisplay(todayShamsi()))}</div>
      </div>
      <table>
        <thead><tr>${tableHead}</tr></thead>
        <tbody>${tableRows}</tbody>
      </table>
    </body>
  </html>`;

  const docObj = printWindow.contentWindow?.document;
  if (!docObj) {
    document.body.removeChild(printWindow);
    return;
  }
  docObj.open();
  docObj.write(html);
  docObj.close();

  setTimeout(() => {
    printWindow.contentWindow?.focus();
    printWindow.contentWindow?.print();
    setTimeout(() => {
      if (document.body.contains(printWindow)) {
        document.body.removeChild(printWindow);
      }
    }, 1500);
  }, 450);
}

export interface DetailedReportSection {
  title: string;
  headers: string[];
  rows: string[][];
  emptyMessage?: string;
}

export function exportDetailedDossierPdf(
  title: string,
  subtitle: string,
  summaryItems: { label: string; value: string }[],
  sections: DetailedReportSection[]
): void {
  const printWindow = document.createElement('iframe');
  printWindow.style.position = 'fixed';
  printWindow.style.right = '0';
  printWindow.style.bottom = '0';
  printWindow.style.width = '0';
  printWindow.style.height = '0';
  printWindow.style.border = '0';
  document.body.appendChild(printWindow);

  const escapeHtml = (val: string) =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const summaryHtml = summaryItems
    .map(
      (item) => `
      <div class="summary-card">
        <div class="summary-label">${escapeHtml(item.label)}</div>
        <div class="summary-val">${escapeHtml(item.value)}</div>
      </div>`
    )
    .join('');

  const sectionsHtml = sections
    .map((sec) => {
      const head = sec.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
      const body =
        sec.rows.length > 0
          ? sec.rows
              .map((r) => `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
              .join('')
          : `<tr><td colspan="${sec.headers.length}" class="empty">${escapeHtml(sec.emptyMessage || 'موردی ثبت نشده است.')}</td></tr>`;
      return `
        <div class="section">
          <h2>${escapeHtml(sec.title)}</h2>
          <table>
            <thead><tr>${head}</tr></thead>
            <tbody>${body}</tbody>
          </table>
        </div>`;
    })
    .join('');

  const html = `<!doctype html>
  <html lang="fa" dir="rtl">
    <head>
      <meta charset="UTF-8" />
      <title>${escapeHtml(title)}</title>
      <link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;600;700&display=swap" rel="stylesheet" />
      <style>
        body { font-family: 'Vazirmatn', Tahoma, sans-serif; direction: rtl; color: #0F172A; padding: 20px; }
        .header { border-bottom: 2px solid #0F2942; padding-bottom: 10px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; }
        .header h1 { margin: 0; font-size: 17px; color: #0F2942; }
        .header p { margin: 4px 0 0; font-size: 11px; color: #475569; }
        .meta { font-size: 10.5px; color: #475569; text-align: left; }
        .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 18px; }
        .summary-card { border: 1px solid #CBD5E1; border-radius: 6px; padding: 8px 10px; background: #F8FAFC; }
        .summary-label { font-size: 10px; color: #64748B; margin-bottom: 3px; }
        .summary-val { font-size: 11.5px; font-weight: 700; color: #0F2942; }
        .section { margin-bottom: 18px; page-break-inside: avoid; }
        .section h2 { font-size: 13px; color: #0F2942; margin: 0 0 8px; border-right: 3px solid #0D9488; padding-right: 8px; }
        table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
        th { background: #0F2942; color: #FFFFFF; padding: 6px 8px; text-align: right; font-weight: 600; }
        td { border: 1px solid #CBD5E1; padding: 6px 8px; text-align: right; vertical-align: top; }
        tr:nth-child(even) td { background: #F8FAFC; }
        td.empty { text-align: center; color: #64748B; padding: 12px; }
        @media print { @page { size: A4 portrait; margin: 10mm; } }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1>${escapeHtml(title)}</h1>
          <p>${escapeHtml(subtitle)}</p>
        </div>
        <div class="meta">سامانه مدیریت جرقه<br />تاریخ چاپ: ${escapeHtml(formatShamsiDisplay(todayShamsi()))}</div>
      </div>
      <div class="summary-grid">${summaryHtml}</div>
      ${sectionsHtml}
    </body>
  </html>`;

  const docObj = printWindow.contentWindow?.document;
  if (!docObj) {
    document.body.removeChild(printWindow);
    return;
  }
  docObj.open();
  docObj.write(html);
  docObj.close();

  setTimeout(() => {
    printWindow.contentWindow?.focus();
    printWindow.contentWindow?.print();
    setTimeout(() => {
      if (document.body.contains(printWindow)) {
        document.body.removeChild(printWindow);
      }
    }, 1500);
  }, 450);
}

