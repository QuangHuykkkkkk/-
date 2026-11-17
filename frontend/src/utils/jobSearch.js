/**
 * Bộ lọc trang Tìm việc: chuyển qua lại giữa URL ↔ object bộ lọc ↔ tham số API.
 *
 * URL ví dụ: /viec-lam?q=phuc+vu&tinh=79&quan=760&nganh=3,5&luong-don-vi=hour&luong-tu=25000
 *            &khung-gio=toi,cuoi-tuan&ky-nang=12&xac-minh=1&sap-xep=moi&trang=2
 */

/** Khung giờ chọn nhanh: dayOfWeek 1 = Thứ Hai … 7 = Chủ Nhật */
export const SLOT_CHIPS = {
  sang: { days: [1, 2, 3, 4, 5, 6, 7], start: '06:00', end: '12:00' },
  chieu: { days: [1, 2, 3, 4, 5, 6, 7], start: '12:00', end: '18:00' },
  toi: { days: [1, 2, 3, 4, 5, 6, 7], start: '18:00', end: '23:00' },
  'cuoi-tuan': { days: [6, 7], start: '00:00', end: '24:00' },
};
export const SLOT_KEYS = Object.keys(SLOT_CHIPS);

/** Đơn vị lương có thể lọc */
export const SALARY_FILTER_UNITS = ['hour', 'day', 'month'];

/** Số ngày tối thiểu còn lại của bộ lọc "Hạn nộp" */
export const MIN_DAYS_LEFT = 3;

export const SORTS = { moi: 'newest', 'phu-hop': 'relevance' };

/** Các nhóm bộ lọc (dùng cho chip, gợi ý bỏ lọc, đếm số bộ lọc) */
export const FILTER_GROUPS = ['q', 'location', 'industries', 'salary', 'slots', 'skills', 'deadline', 'verified'];
/** Nhóm tính vào nút "Bộ lọc (n)" (từ khoá + khu vực nằm ở thanh tìm kiếm) */
const PANEL_GROUPS = ['industries', 'salary', 'slots', 'skills', 'deadline', 'verified'];

export const EMPTY_FILTERS = Object.freeze({
  q: '',
  province: null,
  district: null,
  industries: [],
  salaryUnit: null,
  salaryFrom: null,
  salaryTo: null,
  slots: [],
  calendar: [],
  skills: [],
  deadline: false,
  verified: false,
  sort: 'moi',
  page: 1,
});

const toMinutes = (time) => {
  const [h, m] = String(time).split(':').map(Number);
  return h * 60 + (m || 0);
};
const pad = (n) => String(n).padStart(2, '0');
const fromMinutes = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/** Lịch tự chọn ↔ chuỗi URL: "1.1800-2200,3.0800-1200" */
export const encodeCalendar = (slots = []) =>
  slots.map((s) => `${s.dayOfWeek}.${s.start.replace(':', '')}-${s.end.replace(':', '')}`).join(',');

export const decodeCalendar = (text = '') =>
  String(text)
    .split(',')
    .map((part) => part.match(/^([1-7])\.(\d{2})(\d{2})-(\d{2})(\d{2})$/))
    .filter(Boolean)
    .map(([, day, h1, m1, h2, m2]) => ({ dayOfWeek: Number(day), start: `${h1}:${m1}`, end: `${h2}:${m2}` }))
    .filter((s) => toMinutes(s.start) < toMinutes(s.end));

/** Hai khung giờ có giao nhau không (cùng ngày, khoảng thời gian chồng lên nhau) */
export const slotsOverlap = (a, b) =>
  a.dayOfWeek === b.dayOfWeek && toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end);

/** Danh sách mã chip → các khung giờ cụ thể */
export const expandSlotChips = (codes = []) =>
  codes.flatMap((code) => {
    const chip = SLOT_CHIPS[code];
    if (!chip) return [];
    return chip.days.map((dayOfWeek) => ({ dayOfWeek, start: chip.start, end: fromMinutes(Math.min(toMinutes(chip.end), 24 * 60)) }));
  });

const csvNumbers = (value) =>
  String(value ?? '')
    .split(',')
    .map((x) => Number(x))
    .filter((x) => Number.isInteger(x) && x > 0);
const positive = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** URLSearchParams → bộ lọc */
export const parseSearchParams = (params) => {
  const unit = params.get('luong-don-vi');
  const sort = params.get('sap-xep');
  return {
    q: (params.get('q') ?? '').trim(),
    province: positive(params.get('tinh')),
    district: positive(params.get('quan')),
    industries: csvNumbers(params.get('nganh')),
    salaryUnit: SALARY_FILTER_UNITS.includes(unit) ? unit : null,
    salaryFrom: positive(params.get('luong-tu')),
    salaryTo: positive(params.get('luong-den')),
    slots: String(params.get('khung-gio') ?? '')
      .split(',')
      .filter((x) => SLOT_KEYS.includes(x)),
    calendar: decodeCalendar(params.get('lich') ?? ''),
    skills: csvNumbers(params.get('ky-nang')),
    deadline: params.get('han') === String(MIN_DAYS_LEFT),
    verified: params.get('xac-minh') === '1',
    sort: sort in SORTS ? sort : 'moi',
    page: Math.max(Number(params.get('trang')) || 1, 1),
  };
};

/** Bộ lọc → URLSearchParams (bỏ giá trị rỗng; trang 1 không ghi) */
export const toSearchParams = (filters) => {
  const params = new URLSearchParams();
  const set = (key, value) => {
    if (value !== null && value !== undefined && value !== '' && value !== false) params.set(key, String(value));
  };
  set('q', filters.q?.trim());
  set('tinh', filters.province);
  set('quan', filters.province ? filters.district : null);
  set('nganh', filters.industries?.join(','));
  if (filters.salaryUnit) {
    set('luong-don-vi', filters.salaryUnit);
    set('luong-tu', filters.salaryFrom);
    set('luong-den', filters.salaryTo);
  }
  set('khung-gio', filters.slots?.join(','));
  set('lich', encodeCalendar(filters.calendar));
  set('ky-nang', filters.skills?.join(','));
  if (filters.deadline) set('han', MIN_DAYS_LEFT);
  if (filters.verified) set('xac-minh', 1);
  if (filters.sort && filters.sort !== 'moi') set('sap-xep', filters.sort);
  if (filters.page > 1) set('trang', filters.page);
  return params;
};

/** Mã khung giờ gửi API: chip ("toi") và khung tự chọn ("1@18:00-22:00") */
const slotTokens = (filters) => [...filters.slots, ...filters.calendar.map((s) => `${s.dayOfWeek}@${s.start}-${s.end}`)];

/** Tên nhóm lọc ở frontend → tên tham số filter của GET /jobs/count-without */
const COUNT_FILTER_NAMES = { location: 'area' };
export const countFilterName = (group) => COUNT_FILTER_NAMES[group] ?? group;

/** Bộ lọc → tham số GET /jobs */
export const toApiParams = (filters, pageSize = 12) => {
  const params = {
    q: filters.q || undefined,
    province: filters.province ?? undefined,
    district: filters.province ? filters.district ?? undefined : undefined,
    industries: filters.industries.length ? filters.industries.join(',') : undefined,
    salaryUnit: filters.salaryUnit ?? undefined,
    salaryFrom: filters.salaryUnit ? filters.salaryFrom ?? undefined : undefined,
    salaryTo: filters.salaryUnit ? filters.salaryTo ?? undefined : undefined,
    // Khung giờ chọn nhanh + lịch tự chọn gộp chung vào slots: "toi,cuoi-tuan,1@18:00-22:00"
    slots: slotTokens(filters).length ? slotTokens(filters).join(',') : undefined,
    skills: filters.skills.length ? filters.skills.join(',') : undefined,
    minDaysLeft: filters.deadline ? MIN_DAYS_LEFT : undefined,
    verified: filters.verified ? 1 : undefined,
    sort: filters.q && filters.sort === 'phu-hop' ? 'relevance' : 'newest',
    page: filters.page,
    pageSize,
  };
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined));
};

/** Nhóm bộ lọc đang bật */
export const isGroupActive = (filters, group) => {
  switch (group) {
    case 'q':
      return Boolean(filters.q);
    case 'location':
      return Boolean(filters.province);
    case 'industries':
      return filters.industries.length > 0;
    case 'salary':
      return Boolean(filters.salaryUnit);
    case 'slots':
      return filters.slots.length > 0 || filters.calendar.length > 0;
    case 'skills':
      return filters.skills.length > 0;
    case 'deadline':
      return filters.deadline;
    case 'verified':
      return filters.verified;
    default:
      return false;
  }
};

export const activeGroups = (filters) => FILTER_GROUPS.filter((g) => isGroupActive(filters, g));
export const panelFilterCount = (filters) => PANEL_GROUPS.filter((g) => isGroupActive(filters, g)).length;

/** Bỏ một nhóm bộ lọc (về trang 1) */
export const withoutGroup = (filters, group) => {
  const next = { ...filters, page: 1 };
  if (group === 'q') {
    next.q = '';
    next.sort = 'moi';
  }
  if (group === 'location') Object.assign(next, { province: null, district: null });
  if (group === 'industries') next.industries = [];
  if (group === 'salary') Object.assign(next, { salaryUnit: null, salaryFrom: null, salaryTo: null });
  if (group === 'slots') Object.assign(next, { slots: [], calendar: [] });
  if (group === 'skills') next.skills = [];
  if (group === 'deadline') next.deadline = false;
  if (group === 'verified') next.verified = false;
  return next;
};

/** Các bộ lọc trong khung bên trái (giữ từ khoá, khu vực, sắp xếp) được xoá hết */
export const clearPanelFilters = (filters) => PANEL_GROUPS.reduce((acc, group) => withoutGroup(acc, group), filters);

/** Toạ độ gần nhất (km, công thức haversine) — dùng cho "Gần tôi" */
export const distanceKm = (a, b) => {
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};
