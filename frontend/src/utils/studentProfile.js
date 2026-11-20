/**
 * Tiện ích hồ sơ sinh viên dùng chung (trang Hồ sơ, Hồ sơ nhanh, Ứng tuyển).
 */

/**
 * PATCH /student/profile/basic thay cả nhóm: trường bỏ trống sẽ bị xoá → luôn gửi đủ các trường hiện có.
 * @param {object} profile  profile trong GET /student/profile
 * @param {object} [overrides]
 */
export const basicPayload = (profile, overrides = {}) => ({
  fullName: profile.fullName ?? '',
  dateOfBirth: profile.dateOfBirth || null,
  phone: profile.phone ?? '',
  contactEmail: profile.contactEmail ?? '',
  onlineProfileUrl: profile.onlineProfileUrl ?? '',
  avatarFileId: profile.avatar?.id ?? null,
  version: profile.version,
  ...overrides,
});

/** Mốc màu mức hoàn thiện: < 50% danger, 50–79% warning, ≥ 80% success */
export const completenessTone = (pct) => {
  if (pct >= 80) return 'success';
  if (pct >= 50) return 'warning';
  return 'danger';
};

/** Các trường tối thiểu để ứng tuyển (khớp REQUIRED_FOR_APPLY của backend) */
export const REQUIRED_FOR_APPLY = ['fullName', 'phone', 'schoolName', 'availability'];

/** Tạo khoá chống trùng cho mỗi lần vào trang ứng tuyển */
export const newIdempotencyKey = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
};

/** sessionStorage có thể bị chặn → luôn bọc try/catch */
export const sessionGet = (key) => {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

export const sessionSet = (key, value) => {
  try {
    if (value === null || value === '') window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    /* trình duyệt chặn sessionStorage */
  }
};

/** Chèn đoạn văn vào vị trí con trỏ (hoặc cuối) của textarea, không vượt quá max ký tự */
export const insertAtCursor = (textarea, current, snippet, max) => {
  const start = textarea?.selectionStart ?? current.length;
  const end = textarea?.selectionEnd ?? current.length;
  const before = current.slice(0, start);
  const sep = before && !/\s$/.test(before) ? ' ' : '';
  return `${before}${sep}${snippet}${current.slice(end)}`.slice(0, max);
};
