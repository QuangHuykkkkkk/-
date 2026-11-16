/**
 * Ngày theo giờ Việt Nam (Asia/Ho_Chi_Minh). Hạn nộp lưu kiểu DATE ('YYYY-MM-DD').
 */

const VN_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** 'YYYY-MM-DD' của hôm nay (giờ VN) + n ngày */
export const isoDatePlus = (days = 0, from = new Date()) => {
  const [y, m, d] = VN_DATE.format(from).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

export const todayIso = () => isoDatePlus(0);

/** Chuỗi 'YYYY-MM-DD' hợp lệ (đúng ngày có thật) */
export const isIsoDate = (value) => {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/** 'YYYY-MM-DD' → Date (UTC 00:00) để ghi cột @db.Date */
export const dateOnlyToDb = (value) => (isIsoDate(value) ? new Date(`${value}T00:00:00.000Z`) : null);

/** Date của cột @db.Date → 'YYYY-MM-DD' */
export const dbToDateOnly = (date) => (date ? new Date(date).toISOString().slice(0, 10) : null);

/** Số ngày từ hôm nay tới 'YYYY-MM-DD' (âm = đã qua) */
export const daysUntil = (value) => {
  if (!isIsoDate(value)) return null;
  return Math.round((Date.parse(`${value}T00:00:00Z`) - Date.parse(`${todayIso()}T00:00:00Z`)) / 86_400_000);
};
