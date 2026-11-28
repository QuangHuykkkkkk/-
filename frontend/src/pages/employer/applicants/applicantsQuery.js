import { decodeCalendar, encodeCalendar } from '../../../utils/jobSearch';

/**
 * Bộ lọc trang "Ứng viên theo tin": URL ↔ object ↔ tham số API.
 * URL ví dụ: ?xem=bang&nhom=applied,reviewing&ky-nang=1,22&truong=bach+khoa&khu-vuc=19&lich=1.1800-2200
 *            &tu=2026-11-01&den=2026-11-30&diem=50&chua-xem=1&sap-xep=diem&q=lan&trang=2
 */

export const GROUPS = ['applied', 'reviewing', 'interviewing', 'offered', 'hired', 'closed'];
/** Cột của bảng cột (cột "Đã kết thúc" thu gọn bên phải) */
export const BOARD_GROUPS = ['applied', 'reviewing', 'interviewing', 'offered', 'hired'];
export const SORTS = { moi: 'newest', diem: 'score', lich: 'schedule' };
const SORT_TO_URL = { newest: 'moi', score: 'diem', schedule: 'lich' };

const csvNumbers = (value) =>
  String(value ?? '')
    .split(',')
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
const isoDate = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? value : '');

export const parseApplicantParams = (params) => {
  const score = Number(params.get('diem'));
  return {
    view: params.get('xem') === 'bang' ? 'table' : params.get('xem') === 'cot' ? 'board' : null,
    groups: String(params.get('nhom') ?? '')
      .split(',')
      .filter((g) => GROUPS.includes(g)),
    q: (params.get('q') ?? '').trim(),
    skills: csvNumbers(params.get('ky-nang')),
    school: (params.get('truong') ?? '').trim(),
    areas: csvNumbers(params.get('khu-vuc')),
    slots: decodeCalendar(params.get('lich') ?? ''),
    from: isoDate(params.get('tu')),
    to: isoDate(params.get('den')),
    minScore: Number.isFinite(score) && score > 0 ? Math.min(score, 100) : null,
    unseen: params.get('chua-xem') === '1',
    sort: SORTS[params.get('sap-xep')] ?? 'newest',
    page: Math.max(Number(params.get('trang')) || 1, 1),
  };
};

export const toApplicantParams = (f) => {
  const p = new URLSearchParams();
  const set = (k, v) => v !== null && v !== undefined && v !== '' && p.set(k, String(v));
  if (f.view) set('xem', f.view === 'table' ? 'bang' : 'cot');
  set('nhom', f.groups.join(','));
  set('q', f.q);
  set('ky-nang', f.skills.join(','));
  set('truong', f.school);
  set('khu-vuc', f.areas.join(','));
  set('lich', encodeCalendar(f.slots));
  set('tu', f.from);
  set('den', f.to);
  set('diem', f.minScore);
  if (f.unseen) set('chua-xem', 1);
  if (f.sort !== 'newest') set('sap-xep', SORT_TO_URL[f.sort]);
  if (f.page > 1) set('trang', f.page);
  return p;
};

/** Tham số API (không gồm trang / chế độ xem) — dùng chung cho danh sách và chi tiết (nav trước / tiếp) */
export const toApplicantApi = (f) => {
  const params = {
    status: f.groups.length ? f.groups.join(',') : undefined,
    q: f.q || undefined,
    skills: f.skills.length ? f.skills.join(',') : undefined,
    school: f.school || undefined,
    district: f.areas.length ? f.areas.join(',') : undefined,
    slots: f.slots.length ? f.slots.map((s) => `${s.dayOfWeek}@${s.start}-${s.end}`).join(',') : undefined,
    from: f.from || undefined,
    to: f.to || undefined,
    minScore: f.minScore ?? undefined,
    unseen: f.unseen ? 1 : undefined,
    sort: f.sort,
  };
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined));
};

/** Số bộ lọc đang bật (nút "Bộ lọc (n)") */
export const activeFilterCount = (f) =>
  [f.groups.length, f.skills.length, f.school, f.areas.length, f.slots.length, f.from || f.to, f.minScore, f.unseen].filter(Boolean).length;

export const EMPTY_APPLICANT_FILTERS = Object.freeze({
  view: null,
  groups: [],
  q: '',
  skills: [],
  school: '',
  areas: [],
  slots: [],
  from: '',
  to: '',
  minScore: null,
  unseen: false,
  sort: 'newest',
  page: 1,
});
