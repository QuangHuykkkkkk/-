import { ROLE_HOME } from '../config';
import vi from '../i18n/vi';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const isEmail = (value = '') => EMAIL_REGEX.test(String(value).trim());

/** Trả về thông báo lỗi nếu rỗng, ngược lại trả về chuỗi rỗng. */
export const required = (value, message) => {
  const empty = value === null || value === undefined || String(value).trim() === '';
  return empty ? message : '';
};

/**
 * Danh sách điều kiện mật khẩu và trạng thái đạt/chưa đạt.
 * @param {string} password
 * @returns {{ id: string, label: string, passed: boolean }[]}
 */
export const passwordRules = (password = '') => [
  { id: 'length', label: vi.password.rules.length, passed: password.length >= 8 },
  {
    id: 'letterNumber',
    label: vi.password.rules.letterNumber,
    passed: /[A-Za-zÀ-ỹ]/.test(password) && /\d/.test(password),
  },
];

/** Điểm độ mạnh 0–4: hai điều kiện bắt buộc + độ dài ≥ 12 + chữ hoa/thường hoặc ký tự đặc biệt. */
export const passwordStrength = (password = '') => {
  if (!password) return 0;
  let score = passwordRules(password).filter((r) => r.passed).length;
  if (password.length >= 12) score += 1;
  if ((/[a-z]/.test(password) && /[A-Z]/.test(password)) || /[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(score, 4);
};

export const validateEmail = (email) => {
  if (!String(email ?? '').trim()) return vi.validation.emailRequired;
  if (!isEmail(email)) return vi.validation.emailInvalid;
  return '';
};

export const validateNewPassword = (password) => {
  if (!password) return vi.validation.passwordRequired;
  const [length, letterNumber] = passwordRules(password);
  if (!length.passed) return vi.validation.passwordMinLength;
  if (!letterNumber.passed) return vi.validation.passwordLetterNumber;
  return '';
};

export const validateConfirmPassword = (password, confirm) => {
  if (!confirm) return vi.validation.confirmRequired;
  if (password !== confirm) return vi.validation.confirmMismatch;
  return '';
};

/**
 * Chống open redirect: chỉ chấp nhận đường dẫn nội bộ
 * (bắt đầu bằng "/" và không bắt đầu bằng "//" hoặc "/\").
 */
// ---------------- Danh mục (Đợt 1) ----------------

const CATALOG_CODE_REGEX = /^[a-z0-9_]+$/;
const LOCATION_CODE_REGEX = /^\d{1,10}$/;

/** Tên mục danh mục: bắt buộc, tối đa 100 ký tự */
export const validateCatalogName = (name) => {
  const value = String(name ?? '').trim();
  if (!value) return vi.validation.catalogNameRequired;
  if (value.length > 100) return vi.validation.catalogNameMax;
  return '';
};

/** Mã: chữ thường không dấu, số và dấu gạch dưới */
export const validateCatalogCode = (code) => {
  const value = String(code ?? '').trim();
  if (!value) return vi.validation.codeRequired;
  if (!CATALOG_CODE_REGEX.test(value)) return vi.validation.codeFormat;
  if (value.length > 50) return vi.validation.codeMax;
  return '';
};

/** Mã đơn vị hành chính: chỉ chữ số */
export const validateLocationCode = (code) => {
  const value = String(code ?? '').trim();
  if (!value) return vi.validation.locationCodeRequired;
  if (!LOCATION_CODE_REGEX.test(value)) return vi.validation.locationCodeFormat;
  return '';
};

export const validateSortOrder = (value) => {
  if (value === '' || value === null || value === undefined) return '';
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 9999 ? '' : vi.validation.sortOrder;
};

/** Vĩ độ / kinh độ: tuỳ chọn, trong khoảng hợp lệ */
export const validateCoordinate = (value, kind) => {
  if (value === '' || value === null || value === undefined) return '';
  const n = Number(value);
  const max = kind === 'lat' ? 90 : 180;
  if (!Number.isFinite(n) || n < -max || n > max) {
    return kind === 'lat' ? vi.validation.latitude : vi.validation.longitude;
  }
  return '';
};

// ---------------- Hồ sơ đơn vị & xác minh (Đợt 1 — Bước 2) ----------------

/** Bắt buộc + giới hạn độ dài */
export const validateText = (value, { required: isRequired = false, max = 255, requiredMessage } = {}) => {
  const text = String(value ?? '').trim();
  if (!text) return isRequired ? (requiredMessage ?? vi.validation.fieldRequired) : '';
  if (text.length > max) return vi.validation.maxLength(max);
  return '';
};

/** Số điện thoại Việt Nam: 10 chữ số, bắt đầu bằng 0 (bỏ trống được nếu không bắt buộc) */
export const validateVnPhone = (value, isRequired = false) => {
  const text = String(value ?? '').replace(/\s/g, '');
  if (!text) return isRequired ? vi.validation.phoneRequired : '';
  return /^0\d{9}$/.test(text) ? '' : vi.validation.phoneFormat;
};

/** Email tuỳ chọn */
export const validateOptionalEmail = (value) => (String(value ?? '').trim() && !isEmail(value) ? vi.validation.emailInvalid : '');

/** Website tuỳ chọn, phải có http:// hoặc https:// */
export const validateWebsite = (value) => {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return /^https?:\/\/[^\s.]+\.[^\s]{2,}$/i.test(text) ? '' : vi.validation.website;
};

/** Mã số thuế: 10 hoặc 13 chữ số; không bắt buộc với cá nhân */
export const validateTaxCode = (value, employerType) => {
  const text = String(value ?? '').trim();
  if (!text) return employerType === 'individual' ? '' : vi.validation.taxCodeRequired;
  return /^(\d{10}|\d{13})$/.test(text) ? '' : vi.validation.taxCodeFormat;
};

/** Số CCCD: 12 chữ số */
export const validateIdNumber = (value) => {
  const text = String(value ?? '').trim();
  if (!text) return vi.validation.idNumberRequired;
  return /^\d{12}$/.test(text) ? '' : vi.validation.idNumberFormat;
};

/** Chặn ký tự không hợp lệ khi gõ mã: đổi sang chữ thường, bỏ ký tự ngoài [a-z0-9_] */
export const sanitizeCatalogCode = (value) => String(value).toLowerCase().replace(/[^a-z0-9_]/g, '');

/**
 * Kiểm tra tệp trước khi tải lên.
 * @param {File} file
 * @param {{ maxBytes: number, accept: string[] }} rule  accept: phần mở rộng, ví dụ ['.csv']
 */
export const validateFile = (file, { maxBytes, accept }) => {
  if (!file) return vi.validation.fileRequired;
  const name = file.name.toLowerCase();
  if (!accept.some((ext) => name.endsWith(ext))) return vi.validation.fileType(accept.join(', '));
  if (file.size > maxBytes) return vi.validation.fileTooLarge(Math.round(maxBytes / 1024 / 1024));
  return '';
};

export const isSafeNext = (next) =>
  typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\');

/**
 * Trang mở sau khi đăng nhập. Sinh viên quay lại trang đang xem (?next=);
 * NTD và Admin vào thẳng trang quản lý, chỉ theo ?next= khi đó là một trang trong khu vực của mình.
 */
export const pathAfterLogin = (role, next) => {
  const home = ROLE_HOME[role] ?? '/';
  if (!isSafeNext(next)) return home;
  if (role === 'student') return next;
  return next === home || next.startsWith(`${home}/`) || next.startsWith(`${home}?`) ? next : home;
};

// ---------------- Tin tuyển dụng (Đợt 1 — Bước 3) ----------------

/** "YYYY-MM-DD" của ngày hôm nay + n ngày (theo giờ máy) */
export const isoDatePlus = (days, from = new Date()) => {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Hạn nộp: bắt buộc, sau hôm nay, không quá maxDays ngày */
export const validateDeadline = (value, maxDays) => {
  if (!value) return vi.validation.deadlineRequired;
  if (value <= isoDatePlus(0)) return vi.validation.deadlineFuture;
  if (value > isoDatePlus(maxDays)) return vi.validation.deadlineMax(maxDays);
  return '';
};

/**
 * Kiểm tra toàn bộ form tin tuyển dụng.
 * @param {object} v  Giá trị form
 * @param {{ employerHasAddress: boolean, maxSkills: number, headcountMax: number, deadlineMaxDays: number }} ctx
 * @returns {Record<string, string>} lỗi theo tên trường (chỉ chứa trường có lỗi)
 */
export const validateJob = (v, ctx) => {
  const e = {};
  e.title = validateText(v.title, { required: true, max: 200, requiredMessage: vi.validation.jobTitleRequired });
  if (!v.industryId) e.industryId = vi.validation.industryRequired;
  const headcount = Number(v.headcount);
  if (!Number.isInteger(headcount) || headcount < 1 || headcount > ctx.headcountMax) {
    e.headcount = vi.validation.headcountRange(ctx.headcountMax);
  }
  e.description = validateText(v.description, { required: true, max: 5000, requiredMessage: vi.validation.descriptionRequired });
  e.requirements = validateText(v.requirements, { max: 3000 });
  e.benefits = validateText(v.benefits, { max: 3000 });
  if ((v.skills ?? []).length > ctx.maxSkills) e.skills = vi.validation.skillsMax(ctx.maxSkills);

  if (!v.salaryNegotiable) {
    if (!v.salaryMin) e.salaryMin = vi.validation.salaryMinRequired;
    if (v.salaryMax && v.salaryMin && Number(v.salaryMax) < Number(v.salaryMin)) e.salaryMax = vi.validation.salaryMaxGteMin;
    if (!v.salaryUnit) e.salaryUnit = vi.validation.salaryUnitRequired;
  }
  e.salaryNote = validateText(v.salaryNote, { max: 200 });

  if (v.useEmployerAddress) {
    if (!ctx.employerHasAddress) e.location = vi.validation.employerAddressMissing;
  } else {
    if (!v.location?.wardId) e.location = vi.validation.locationWardRequired;
    e.workAddress = validateText(v.workAddress, { required: true, max: 255, requiredMessage: vi.validation.workAddressRequired });
  }

  if (!(v.schedules ?? []).length) e.schedules = vi.validation.schedulesRequired;
  e.scheduleNote = validateText(v.scheduleNote, { max: 300 });

  e.applicationDeadline = validateDeadline(v.applicationDeadline, ctx.deadlineMaxDays);
  e.contactName = validateText(v.contactName, { required: true, max: 100, requiredMessage: vi.validation.contactNameRequired });
  e.contactPhone = validateVnPhone(v.contactPhone, true);
  e.contactEmail = validateOptionalEmail(v.contactEmail);

  return Object.fromEntries(Object.entries(e).filter(([, message]) => message));
};
