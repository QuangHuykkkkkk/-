/**
 * Tạo và tải file lịch .ics (RFC 5545) bằng JS thuần — dùng cho "Thêm vào lịch".
 * Thời gian ghi theo UTC (đuôi Z) nên mọi ứng dụng lịch tự đổi đúng giờ địa phương.
 */

const pad = (n) => String(n).padStart(2, '0');

/** Date → "20261119T110000Z" */
const icsDate = (value) => {
  const d = new Date(value);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
};

/** Thoát ký tự đặc biệt trong TEXT: \ ; , xuống dòng */
const escapeText = (text = '') => String(text).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Gập dòng dài hơn 75 octet (đơn giản hoá: theo ký tự) */
const fold = (line) => {
  const out = [];
  for (let i = 0; i < line.length; i += 70) out.push((i ? ' ' : '') + line.slice(i, i + 70));
  return out.join('\r\n');
};

/**
 * @param {{ uid: string, title: string, start: string|Date, end: string|Date, location?: string, description?: string, url?: string }} event
 * @returns {string} nội dung file .ics
 */
export const buildIcs = (event) => {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Viec Lam SV//Lich phong van//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.uid}`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(event.start)}`,
    `DTEND:${icsDate(event.end)}`,
    `SUMMARY:${escapeText(event.title)}`,
    event.location ? `LOCATION:${escapeText(event.location)}` : null,
    event.description ? `DESCRIPTION:${escapeText(event.description)}` : null,
    event.url ? `URL:${event.url}` : null,
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(event.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);
  return `${lines.map(fold).join('\r\n')}\r\n`;
};

/** Tải file .ics về máy */
export const downloadIcs = (event, fileName = 'lich-phong-van.ics') => {
  const blob = new Blob([buildIcs(event)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
