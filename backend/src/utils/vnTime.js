/**
 * Thời điểm theo giờ Việt Nam (UTC+7, không có giờ mùa hè).
 * Server lưu UTC; client gửi ISO có múi giờ ('2026-11-19T18:00:00+07:00' hoặc '...Z').
 */

export const VN_TZ = 'Asia/Ho_Chi_Minh';
const OFFSET_MS = 7 * 3_600_000;
const MINUTE = 60_000;
const DAY = 86_400_000;

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/** ISO có múi giờ → Date; sai định dạng / thiếu múi giờ → null */
export const parseInstant = (value) => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string' || !ISO_INSTANT.test(value.trim())) return null;
  const date = new Date(value.trim());
  return Number.isNaN(date.getTime()) ? null : date;
};

/** Các thành phần ngày giờ VN: { isoDate, dayOfWeek (1 = Thứ Hai … 7 = CN), minutes (từ 0h), hhmm } */
export const vnParts = (date) => {
  const d = new Date(new Date(date).getTime() + OFFSET_MS);
  const isoDate = d.toISOString().slice(0, 10);
  const minutes = d.getUTCHours() * 60 + d.getUTCMinutes();
  return {
    isoDate,
    dayOfWeek: ((d.getUTCDay() + 6) % 7) + 1,
    minutes,
    hour: d.getUTCHours(),
    hhmm: d.toISOString().slice(11, 16),
  };
};

/** 'YYYY-MM-DD' + 'HH:mm' (giờ VN) → Date */
export const vnDateTime = (isoDate, hhmm = '00:00') => new Date(`${isoDate}T${hhmm}:00+07:00`);

/** 0h (giờ VN) của ngày chứa `date`, cộng thêm n ngày */
export const vnStartOfDay = (date = new Date(), plusDays = 0) =>
  new Date(vnDateTime(vnParts(date).isoDate).getTime() + plusDays * DAY);

/** 0h Thứ Hai (giờ VN) của tuần chứa `date` */
export const vnStartOfWeek = (date = new Date()) => vnStartOfDay(date, -(vnParts(date).dayOfWeek - 1));

export const addMinutes = (date, minutes) => new Date(new Date(date).getTime() + minutes * MINUTE);

export const addDays = (date, days) => new Date(new Date(date).getTime() + days * DAY);

/** Hai khoảng [aStart, aEnd) và [bStart, bEnd) giao nhau */
export const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;

const WEEKDAY = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];

/** "Thứ Tư, 19/11 · 18:00–18:30" */
export const formatRangeVn = (start, end) => {
  const s = vnParts(start);
  const [, m, d] = s.isoDate.split('-');
  return `${WEEKDAY[s.dayOfWeek - 1]}, ${d}/${m} · ${s.hhmm}${end ? `–${vnParts(end).hhmm}` : ''}`;
};

/** "19/11/2026" */
export const formatDateVn = (date) => {
  const [y, m, d] = (typeof date === 'string' ? date : vnParts(date).isoDate).split('-');
  return `${d}/${m}/${y}`;
};

/** "25.000" */
export const formatMoney = (value) => (value === null || value === undefined ? '' : Number(value).toLocaleString('vi-VN'));

const UNIT_LABEL = { hour: 'giờ', shift: 'ca', day: 'ngày', week: 'tuần', month: 'tháng', task: 'công việc' };
export const salaryUnitLabel = (unit) => UNIT_LABEL[unit] ?? unit ?? '';

/** "25.000 đ/giờ" */
export const formatSalary = (amount, unit) => (amount === null || amount === undefined ? '' : `${formatMoney(amount)} đ/${salaryUnitLabel(unit)}`);
