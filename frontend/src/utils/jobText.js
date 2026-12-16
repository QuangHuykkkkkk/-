import { SENSITIVE_KEYWORDS } from '../config';

/**
 * Tiện ích nội dung tin tuyển dụng: tìm từ khoá nhạy cảm, tách đoạn/gạch đầu dòng, định dạng ô nhập tiền.
 */

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Các trường văn bản được quét từ khoá nhạy cảm */
export const SCANNED_FIELDS = ['title', 'description', 'requirements', 'benefits', 'salaryNote', 'scheduleNote'];

/**
 * Từ khoá nhạy cảm xuất hiện trong tin (không phân biệt hoa thường).
 * @param {object} job
 * @param {string[]} [keywords=SENSITIVE_KEYWORDS]
 * @returns {string[]} danh sách từ khoá tìm thấy (không trùng)
 */
export const findSensitiveKeywords = (job, keywords = SENSITIVE_KEYWORDS) => {
  const text = SCANNED_FIELDS.map((key) => job?.[key] ?? '').join('\n').toLowerCase();
  return keywords.filter((keyword) => text.includes(keyword.toLowerCase()));
};

/**
 * Tách chuỗi thành các đoạn có đánh dấu từ khoá: [{ text, mark }] — dùng để tô vàng (<mark>).
 * @param {string} text
 * @param {string[]} keywords
 */
export const splitHighlights = (text, keywords = []) => {
  if (!text || !keywords.length) return [{ text: text ?? '', mark: false }];
  const pattern = new RegExp(`(${keywords.map(escapeRegex).join('|')})`, 'gi');
  return text
    .split(pattern)
    .filter((part) => part !== '')
    .map((part) => ({ text: part, mark: keywords.some((k) => k.toLowerCase() === part.toLowerCase()) }));
};

/**
 * Chia văn bản thành khối: đoạn văn hoặc danh sách gạch đầu dòng (dòng bắt đầu bằng "- ").
 * @param {string} text
 * @returns {{ type: 'p'|'ul', lines: string[] }[]}
 */
export const toBlocks = (text = '') => {
  const blocks = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const bullet = /^\s*[-•]\s+/.test(line);
    const content = bullet ? line.replace(/^\s*[-•]\s+/, '') : line;
    const last = blocks.at(-1);
    if (bullet && last?.type === 'ul') last.lines.push(content);
    else blocks.push({ type: bullet ? 'ul' : 'p', lines: [content] });
  }
  return blocks;
};

/** 25000 → "25.000" (ô nhập tiền) */
export const formatMoneyInput = (value) =>
  value === null || value === undefined || value === '' ? '' : Number(value).toLocaleString('vi-VN');

/** "25.000" → 25000; chuỗi rỗng → null */
export const parseMoneyInput = (text) => {
  const digits = String(text ?? '').replace(/\D/g, '').slice(0, 12);
  return digits ? Number(digits) : null;
};

/** Lịch dạng ngắn: "T2 18:00–22:00 · T4 18:00–22:00" */
export const scheduleText = (slots = [], dayShort = []) =>
  [...slots]
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.start.localeCompare(b.start))
    .map((s) => `${dayShort[s.dayOfWeek - 1]} ${s.start}–${s.end}`)
    .join(' · ');

/**
 * Lịch tóm tắt cho thẻ tin: gộp các ngày cùng khung giờ — "T2, T4, T6 · 18:00–22:00".
 * Nhiều khung giờ khác nhau → hiện 2 nhóm đầu và "+n".
 */
export const summarizeSchedule = (slots = [], dayShort = []) => {
  const groups = new Map();
  for (const s of [...slots].sort((a, b) => a.dayOfWeek - b.dayOfWeek)) {
    const key = `${s.start}–${s.end}`;
    groups.set(key, [...(groups.get(key) ?? []), dayShort[s.dayOfWeek - 1]]);
  }
  const parts = [...groups.entries()].map(([time, list]) => `${list.join(', ')} · ${time}`);
  if (parts.length <= 2) return parts.join(' | ');
  return `${parts.slice(0, 2).join(' | ')} +${parts.length - 2}`;
};

/**
 * Tên các loại hình của tin: tra theo danh mục đang dùng; có loại hình đã ngừng dùng thì lấy tên server gửi kèm (jobTypeNames).
 * @returns {string[]}
 */
export const jobTypeNamesOf = (job, catalogItems = []) => {
  const ids = (job?.jobTypeIds ?? []).map(Number);
  const names = ids.map((id) => catalogItems.find((x) => x.id === id)?.name);
  if (names.every(Boolean)) return names;
  return Array.isArray(job?.jobTypeNames) && job.jobTypeNames.length ? job.jobTypeNames : names.filter(Boolean);
};
