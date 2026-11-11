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
