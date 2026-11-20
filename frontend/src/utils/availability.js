import { DAYS, normalizeSlots, toHHmm, toMinutes } from '../components/common/weekGridUtils';
import vi from '../i18n/vi';

/**
 * Lịch rảnh của sinh viên: chuyển đổi giữa API và WeekGrid, tóm tắt, ca qua đêm.
 * API dùng "23:59" cho cuối ngày (ca qua đêm 22:00–23:59 + 00:00–02:00 hôm sau);
 * WeekGrid dùng "24:00" để tô đủ ô cuối cùng.
 */

const END_OF_DAY_API = '23:59';
const END_OF_DAY_GRID = '24:00';

export const fromApiSlots = (slots = []) =>
  normalizeSlots(slots.map((s) => ({ dayOfWeek: s.dayOfWeek, start: s.start, end: s.end === END_OF_DAY_API ? END_OF_DAY_GRID : s.end })));

export const toApiSlots = (slots = []) =>
  normalizeSlots(slots).map((s) => ({ dayOfWeek: s.dayOfWeek, start: s.start, end: s.end === END_OF_DAY_GRID ? END_OF_DAY_API : s.end }));

/** Tổng giờ/tuần và số ngày có khung rảnh */
export const summarize = (slots = []) => {
  const minutes = slots.reduce((sum, s) => sum + Math.max(0, toMinutes(s.end) - toMinutes(s.start)), 0);
  const days = new Set(slots.map((s) => s.dayOfWeek)).size;
  return { hours: Math.round((minutes / 60) * 10) / 10, days };
};

export const summaryText = (slots) => {
  const { hours, days } = summarize(slots);
  return vi.student.hoursPerWeek(String(hours).replace('.', ','), days);
};

/** Cặp khung tạo thành ca qua đêm: kết thúc 24:00 hôm trước + bắt đầu 00:00 hôm sau */
export const overnightPairs = (slots = []) =>
  slots
    .filter((s) => s.end === END_OF_DAY_GRID)
    .map((s) => {
      const nextDay = s.dayOfWeek === 7 ? 1 : s.dayOfWeek + 1;
      const morning = slots.find((x) => x.dayOfWeek === nextDay && x.start === '00:00');
      return morning ? { day: s.dayOfWeek, start: s.start, nextDay, end: morning.end } : null;
    })
    .filter(Boolean);

/** Khung ngắn hơn 1 giờ (trừ phần nối của ca qua đêm) */
export const shortSlots = (slots = []) => {
  const pairs = overnightPairs(slots);
  const partOfOvernight = (s) =>
    pairs.some((p) => (p.day === s.dayOfWeek && s.end === END_OF_DAY_GRID) || (p.nextDay === s.dayOfWeek && s.start === '00:00'));
  return slots.filter((s) => toMinutes(s.end) - toMinutes(s.start) < 60 && !partOfOvernight(s));
};

/** Giờ bắt đầu sớm nhất để lưới hiển thị đủ (mặc định 06:00; ca qua đêm 00:00–02:00 cần lưới từ 0 giờ) */
export const gridMinHour = (slots = [], fallback = 6) => {
  const earliest = Math.min(...slots.map((s) => Math.floor(toMinutes(s.start) / 60)), fallback);
  return Math.max(0, Math.min(fallback, earliest));
};

/** Mẫu nhanh của trang Lịch rảnh */
export const STUDENT_PRESETS = [
  {
    label: vi.weekGrid.presetEveningsWeekdays,
    apply: (slots) => normalizeSlots([...slots, ...[1, 2, 3, 4, 5].map((d) => ({ dayOfWeek: d, start: '18:00', end: '22:00' }))]),
  },
  {
    label: vi.weekGrid.presetWeekendDay,
    apply: (slots) => normalizeSlots([...slots, ...[6, 7].map((d) => ({ dayOfWeek: d, start: '08:00', end: '22:00' }))]),
  },
];

export const sameSlots = (a = [], b = []) => JSON.stringify(normalizeSlots(a)) === JSON.stringify(normalizeSlots(b));

export const dayShortName = (day) => vi.weekGrid.daysShort[day - 1];

export { DAYS, toHHmm };
