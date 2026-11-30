import { isIsoDate, isoDatePlus } from './date.js';
import { validationError } from './http.js';
import { addDays, vnDateTime, vnParts } from './vnTime.js';

/**
 * Khoảng thời gian + gom nhóm cho trang thống kê (ngày theo giờ Việt Nam, tính cả ngày cuối).
 */

const DAY = 86_400_000;
export const GROUP_BY = ['day', 'week', 'month', 'quarter'];
const MAX_DAYS = 1830;
/** Gom theo ngày quá dài không đọc được trên biểu đồ → tự đổi sang tuần */
const MAX_DAY_BUCKETS = 400;

const utc = (iso) => new Date(`${iso}T00:00:00.000Z`);
const isoOf = (date) => date.toISOString().slice(0, 10);

/** ≤ 31 ngày → ngày, ≤ 6 tháng → tuần, còn lại → tháng */
export const autoGroupBy = (days) => {
  if (days <= 31) return 'day';
  return days <= 184 ? 'week' : 'month';
};

/** Khoá kỳ: ngày '2026-11-30' | tuần = thứ Hai '2026-11-30' | tháng '2026-11' | quý '2026-Q4' */
const periodKey = (iso, groupBy) => {
  if (groupBy === 'day') return iso;
  if (groupBy === 'week') {
    const date = utc(iso);
    return isoOf(new Date(date.getTime() - ((date.getUTCDay() + 6) % 7) * DAY));
  }
  if (groupBy === 'month') return iso.slice(0, 7);
  return `${iso.slice(0, 4)}-Q${Math.ceil(Number(iso.slice(5, 7)) / 3)}`;
};

/** → { from, to, days, groupBy, start, end (không tính), periods: [khoá], previous: { from, to, start, end } } */
export const buildPeriod = (from, to, requested) => {
  const days = Math.round((utc(to) - utc(from)) / DAY) + 1;
  let groupBy = GROUP_BY.includes(requested) ? requested : autoGroupBy(days);
  if (groupBy === 'day' && days > MAX_DAY_BUCKETS) groupBy = 'week';

  const keyByDay = new Map();
  for (let i = 0; i < days; i += 1) {
    const iso = isoOf(new Date(utc(from).getTime() + i * DAY));
    keyByDay.set(iso, periodKey(iso, groupBy));
  }
  const periods = [...new Set(keyByDay.values())];
  const start = vnDateTime(from);
  const end = addDays(vnDateTime(to), 1);
  const previousStart = addDays(start, -days);
  return {
    from,
    to,
    days,
    groupBy,
    start,
    end,
    periods,
    previous: { from: vnParts(previousStart).isoDate, to: vnParts(addDays(start, -1)).isoDate, start: previousStart, end: start },
    keyByDay,
  };
};

/** from / to / groupBy từ query; mặc định 30 ngày gần nhất */
export const parsePeriod = (query = {}) => {
  const to = query.to === undefined || query.to === '' ? isoDatePlus(0) : query.to;
  const from = query.from === undefined || query.from === '' ? isoDatePlus(-29) : query.from;
  const fields = {};
  if (!isIsoDate(from)) fields.from = 'Ngày bắt đầu không hợp lệ';
  if (!isIsoDate(to)) fields.to = 'Ngày kết thúc không hợp lệ';
  if (!Object.keys(fields).length && from > to) fields.to = 'Ngày kết thúc phải sau ngày bắt đầu';
  if (!Object.keys(fields).length && (utc(to) - utc(from)) / DAY >= MAX_DAYS) fields.from = 'Khoảng thời gian tối đa 5 năm';
  if (Object.keys(fields).length) throw validationError(fields);
  return buildPeriod(from, to, query.groupBy);
};

/** Thông tin kỳ trả về client */
export const presentPeriod = (period, compare) => ({
  from: period.from,
  to: period.to,
  groupBy: period.groupBy,
  days: period.days,
  previous: compare ? { from: period.previous.from, to: period.previous.to } : null,
});

const within = (date, range) => Boolean(date) && date >= range.start && date < range.end;
export const inPeriod = (date, period) => within(date, period);
export const inPrevious = (date, period) => within(date, period.previous);

/** Đếm theo kỳ: Map(khoá kỳ → số lượng). previous = true: kỳ trước, dời tới đúng vị trí của kỳ này */
export const countByPeriod = (dates, period, { previous = false } = {}) => {
  const counts = new Map(period.periods.map((key) => [key, 0]));
  dates.forEach((date) => {
    if (!date) return;
    const key = period.keyByDay.get(vnParts(previous ? addDays(date, period.days) : date).isoDate);
    if (key !== undefined) counts.set(key, counts.get(key) + 1);
  });
  return counts;
};

// ---------------- Số học ----------------

/** Tỷ lệ % 1 chữ số thập phân; mẫu = 0 → null */
export const rate = (part, total) => (total ? Math.round((part / total) * 1000) / 10 : null);

/** % thay đổi so với giá trị trước; trước = 0 → null */
export const deltaPct = (current, previous) =>
  previous && current !== null && previous !== null ? Math.round(((current - previous) / previous) * 1000) / 10 : null;

const round1 = (n) => Math.round(n * 10) / 10;

export const mean = (values) => (values.length ? round1(values.reduce((a, b) => a + b, 0) / values.length) : null);

export const median = (values) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return round1(sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
};
