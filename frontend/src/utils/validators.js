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
export const isSafeNext = (next) =>
  typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\');
