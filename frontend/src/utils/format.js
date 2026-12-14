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

/** Mọi ngày giờ hiển thị theo giờ Việt Nam, dù máy người dùng đặt múi giờ khác */
export const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const vnParts = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VN_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const partsOf = (date) => Object.fromEntries(vnParts.formatToParts(date).map((p) => [p.type, p.value]));
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** → "dd/MM/yyyy" (ngày thuần "yyyy-MM-dd" giữ nguyên, không đổi múi giờ) */
export const formatDate = (value) => {
  const plain = typeof value === 'string' && value.match(DATE_ONLY);
  if (plain) return `${plain[3]}/${plain[2]}/${plain[1]}`;
  const date = toDate(value);
  if (!date) return '';
  const p = partsOf(date);
  return `${p.day}/${p.month}/${p.year}`;
};

/** → "HH:mm" (24 giờ, giờ Việt Nam) */
export const formatTime = (value) => {
  const date = toDate(value);
  if (!date) return '';
  const p = partsOf(date);
  return `${pad(Number(p.hour) % 24)}:${p.minute}`;
};

/** → "dd/MM/yyyy HH:mm" */
export const formatDateTime = (value) => {
  const date = toDate(value);
  return date ? `${formatDate(date)} ${formatTime(date)}` : '';
};

// ---------- Ngày giờ theo giờ Việt Nam cho form / lịch (Đợt 3 — lịch phỏng vấn) ----------

const WEEKDAY_LONG = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** "yyyy-MM-dd" theo giờ VN của một thời điểm */
export const vnDateKey = (value) => {
  const date = toDate(value);
  if (!date) return '';
  const p = partsOf(date);
  return `${p.year}-${p.month}-${p.day}`;
};

/** Ghép ngày "yyyy-MM-dd" + giờ "HH:mm" (giờ VN) → ISO có múi giờ "+07:00" để gửi API */
export const vnIso = (dateKey, hhmm) => (dateKey && hhmm ? `${dateKey}T${hhmm}:00+07:00` : null);

/** Cộng ngày cho khoá ngày "yyyy-MM-dd" (không phụ thuộc múi giờ máy) */
export const addDaysKey = (dateKey, days) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
};

/** 0 = Chủ Nhật … 6 = Thứ Bảy, của khoá ngày */
export const weekdayOfKey = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

/** Thứ Hai đầu tuần của khoá ngày */
export const startOfWeekKey = (dateKey) => addDaysKey(dateKey, -((weekdayOfKey(dateKey) + 6) % 7));

/** "Thứ Tư, 19/11" (hoặc dạng ngắn "T4 19/11") */
export const formatWeekdayDate = (value, short = false) => {
  const key = typeof value === 'string' && DATE_ONLY.test(value) ? value : vnDateKey(value);
  if (!key) return '';
  const names = short ? WEEKDAY_SHORT : WEEKDAY_LONG;
  return `${names[weekdayOfKey(key)]}${short ? ' ' : ', '}${key.slice(8, 10)}/${key.slice(5, 7)}`;
};

/** "Thứ Tư, 19/11 · 18:00–18:30" */
export const formatTimeRange = (start, end) => `${formatWeekdayDate(start)} · ${formatTime(start)}–${formatTime(end)}`;

/** Phút từ 0h (giờ VN) của một thời điểm */
export const vnMinutes = (value) => {
  const date = toDate(value);
  if (!date) return 0;
  const p = partsOf(date);
  return (Number(p.hour) % 24) * 60 + Number(p.minute);
};

/** Thời gian còn lại tới hạn → "2 ngày 5 giờ" / "5 giờ 12 phút" / "12 phút" (null nếu đã qua) */
export const formatRemaining = (value, now = new Date()) => {
  const date = toDate(value);
  if (!date) return null;
  const ms = date.getTime() - now.getTime();
  if (ms <= 0) return null;
  const totalMinutes = Math.floor(ms / 60_000);
  const d = Math.floor(totalMinutes / 1440);
  const h = Math.floor((totalMinutes % 1440) / 60);
  const m = totalMinutes % 60;
  if (d > 0) return `${d} ngày ${h} giờ`;
  if (h > 0) return `${h} giờ ${m} phút`;
  return `${Math.max(m, 1)} phút`;
};

const RELATIVE_STEPS = [
  { unit: 'year', seconds: 365 * 24 * 3600 },
  { unit: 'month', seconds: 30 * 24 * 3600 },
  { unit: 'week', seconds: 7 * 24 * 3600 },
  { unit: 'day', seconds: 24 * 3600 },
  { unit: 'hour', seconds: 3600 },
  { unit: 'minute', seconds: 60 },
];

/** timeAgo(date) → "2 giờ trước", "hôm qua" (Intl trả "Hôm qua" viết hoa, không ghép được vào giữa câu) */
export const timeAgo = (value, now = new Date()) => {
  const date = toDate(value);
  if (!date) return '';
  const diffSeconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(diffSeconds);
  for (const { unit, seconds } of RELATIVE_STEPS) {
    if (abs >= seconds) return relativeFormatter.format(Math.round(diffSeconds / seconds), unit).toLowerCase();
  }
  return relativeFormatter.format(0, 'second').toLowerCase();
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

// ---------- Số liệu thống kê (Đợt 4, 5) ----------

const compactFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const percentFormatter = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** formatNumber(12345) → "12.345"; null → "—" */
export const formatNumber = (value) => (value === null || value === undefined ? '—' : numberFormatter.format(value));

/** Nhãn trục ngắn: 1200 → "1,2 N", 3400000 → "3,4 Tr" */
export const formatCompact = (value) => {
  const n = Number(value);
  if (Math.abs(n) >= 1_000_000) return `${compactFormatter.format(n / 1_000_000)} Tr`;
  if (Math.abs(n) >= 1000) return `${compactFormatter.format(n / 1000)} N`;
  return compactFormatter.format(n);
};

/** formatPercent(12.5) → "12,5%"; null → "—" */
export const formatPercent = (value) => (value === null || value === undefined ? '—' : `${percentFormatter.format(value)}%`);

/** Số giờ → "45 phút" / "8,5 giờ" / "3,2 ngày"; null → "—" */
export const formatHours = (hours) => {
  if (hours === null || hours === undefined) return '—';
  if (hours < 1) return `${Math.round(hours * 60)} phút`;
  if (hours < 48) return `${compactFormatter.format(hours)} giờ`;
  return `${compactFormatter.format(hours / 24)} ngày`;
};

/** Thời gian đã chờ (giờ nguyên) → "dưới 1 giờ" / "5 giờ" / "3 ngày" */
export const formatWaiting = (hours) => {
  if (hours === null || hours === undefined) return '';
  if (hours < 1) return 'dưới 1 giờ';
  return hours < 24 ? `${hours} giờ` : `${Math.floor(hours / 24)} ngày`;
};

/** Khoá kỳ thống kê → nhãn: "30/11", "Tuần 30/11", "11/2026", "Quý 4/2026" */
export const formatPeriod = (key, groupBy = 'day') => {
  const text = String(key ?? '');
  if (/^\d{4}-Q\d$/.test(text)) return `Quý ${text.slice(6)}/${text.slice(0, 4)}`;
  if (/^\d{4}-\d{2}$/.test(text)) return `${text.slice(5)}/${text.slice(0, 4)}`;
  if (!DATE_ONLY.test(text)) return text;
  const short = `${text.slice(8, 10)}/${text.slice(5, 7)}`;
  return groupBy === 'week' ? `Tuần ${short}` : short;
};
