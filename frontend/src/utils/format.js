import vi from '../i18n/vi';

const numberFormatter = new Intl.NumberFormat('vi-VN');
const relativeFormatter = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' });

const pad = (n) => String(n).padStart(2, '0');

const toDate = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** formatVnd(25000) → "25.000 đ" */
export const formatVnd = (amount) => {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return '';
  return `${numberFormatter.format(Number(amount))} đ`;
};

/**
 * formatSalary(25000, 30000, 'hour') → "25.000–30.000 đ/giờ"
 * @param {number|null} min
 * @param {number|null} max
 * @param {'hour'|'shift'|'day'|'week'|'month'|'task'} unit
 */
export const formatSalary = (min, max, unit) => {
  const unitLabel = vi.job.salaryUnits[unit];
  const suffix = unitLabel ? `/${unitLabel}` : '';
  const hasMin = min !== null && min !== undefined;
  const hasMax = max !== null && max !== undefined;

  if (hasMin && hasMax) {
    if (Number(min) === Number(max)) return `${formatVnd(min)}${suffix}`;
    return `${numberFormatter.format(min)}–${formatVnd(max)}${suffix}`;
  }
  if (hasMin) return `${vi.job.salaryFrom} ${formatVnd(min)}${suffix}`;
  if (hasMax) return `${vi.job.salaryTo} ${formatVnd(max)}${suffix}`;
  return vi.job.negotiable;
};

/** → "dd/MM/yyyy" */
export const formatDate = (value) => {
  const date = toDate(value);
  if (!date) return '';
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
};

/** → "HH:mm" (24 giờ) */
export const formatTime = (value) => {
  const date = toDate(value);
  if (!date) return '';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** → "dd/MM/yyyy HH:mm" */
export const formatDateTime = (value) => {
  const date = toDate(value);
  return date ? `${formatDate(date)} ${formatTime(date)}` : '';
};

const RELATIVE_STEPS = [
  { unit: 'year', seconds: 365 * 24 * 3600 },
  { unit: 'month', seconds: 30 * 24 * 3600 },
  { unit: 'week', seconds: 7 * 24 * 3600 },
  { unit: 'day', seconds: 24 * 3600 },
  { unit: 'hour', seconds: 3600 },
  { unit: 'minute', seconds: 60 },
];

/** timeAgo(date) → "2 giờ trước" */
export const timeAgo = (value, now = new Date()) => {
  const date = toDate(value);
  if (!date) return '';
  const diffSeconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(diffSeconds);
  for (const { unit, seconds } of RELATIVE_STEPS) {
    if (abs >= seconds) return relativeFormatter.format(Math.round(diffSeconds / seconds), unit);
  }
  return relativeFormatter.format(0, 'second');
};

/** Số ngày còn lại tới hạn (làm tròn lên), âm nếu đã quá hạn. */
export const daysUntil = (value, now = new Date()) => {
  const date = toDate(value);
  if (!date) return null;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDeadline = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((startOfDeadline - startOfToday) / (24 * 3600 * 1000));
};

/** Đếm ngược dạng "mm:ss" */
export const formatCountdown = (totalSeconds) => {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
};

/** "nguyenvana@gmail.com" → "n***@gmail.com" */
export const maskEmail = (email = '') => {
  const [name, domain] = email.split('@');
  if (!name || !domain) return email;
  return `${name[0]}***@${domain}`;
};

/** Lấy chữ cái đầu để làm avatar: "Nguyễn Minh Anh" → "MA" */
export const getInitials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : parts.at(-2)[0] + parts.at(-1)[0];
  return letters.toUpperCase();
};
