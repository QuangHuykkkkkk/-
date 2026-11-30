/**
 * Xuất CSV: UTF-8 có BOM (Excel đọc đúng tiếng Việt), chặn công thức chèn vào ô.
 */

const cell = (value) => {
  if (value === null || value === undefined) return '';
  let text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  // Excel coi ô bắt đầu bằng = + - @ là công thức (giữ nguyên số âm)
  if (typeof value !== 'number' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** @param {string[]} headers @param {Array<Array>} rows */
export const toCsv = (headers, rows) => `﻿${[headers, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;

export const sendCsv = (res, fileName, csv) =>
  res
    .set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Cache-Control': 'private, no-store',
    })
    .send(csv);
