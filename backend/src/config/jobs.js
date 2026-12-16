/**
 * Cấu hình tin tuyển dụng (Đợt 1 — Bước 3, 4). Khớp frontend/src/config.js (JOB_CONFIG, SENSITIVE_KEYWORDS).
 */

export const JOB_CONFIG = Object.freeze({
  /** Hạn nộp tối đa tính từ hôm nay (ngày) */
  deadlineMaxDays: 90,
  /** Lương theo giờ thấp hơn mức này → cờ "lương bất thường" (frontend cảnh báo mềm) */
  lowHourlyWage: 20_000,
  /** Lương theo giờ / tháng cao hơn mức này → cờ "lương bất thường" */
  highHourlyWage: 200_000,
  highMonthlyWage: 30_000_000,
  maxSkills: 15,
  headcountMax: 1000,
  /** Số tiền tối đa nhập được (khớp cột DECIMAL(12,0)) */
  maxMoney: 999_999_999_999,
});

/** Từ khoá nhạy cảm — gắn cờ khi kiểm duyệt (so khớp không phân biệt hoa thường) */
export const SENSITIVE_KEYWORDS = Object.freeze([
  'đặt cọc',
  'phí hồ sơ',
  'phí đào tạo',
  'giữ cccd',
  'giữ căn cước',
  'giữ bằng',
  'chuyển khoản trước',
  'nộp tiền',
  'mua hàng trước',
]);

/** Các trường văn bản được quét từ khoá nhạy cảm */
export const SCANNED_FIELDS = Object.freeze(['title', 'description', 'requirements', 'benefits', 'salaryNote', 'scheduleNote']);

/** Các trường nội dung của tin (phần cần duyệt) — định dạng API */
export const CONTENT_KEYS = Object.freeze([
  'title', 'industryId', 'jobTypeIds', 'headcount', 'description', 'requirements', 'benefits', 'skills',
  'salaryNegotiable', 'salaryMin', 'salaryMax', 'salaryUnit', 'salaryNote',
  'useEmployerAddress', 'location', 'workAddress', 'schedules', 'scheduleNote',
  'applicationDeadline', 'contactName', 'contactPhone', 'contactEmail',
]);

/** Nhóm so sánh khi Admin duyệt bản sửa (changedFields) */
export const DIFF_GROUPS = Object.freeze({
  title: ['title'],
  industryId: ['industryId'],
  jobTypeIds: ['jobTypeIds'],
  headcount: ['headcount'],
  description: ['description'],
  requirements: ['requirements'],
  benefits: ['benefits'],
  skills: ['skills'],
  salary: ['salaryNegotiable', 'salaryMin', 'salaryMax', 'salaryUnit', 'salaryNote'],
  location: ['useEmployerAddress', 'location', 'workAddress'],
  schedules: ['schedules'],
  scheduleNote: ['scheduleNote'],
  applicationDeadline: ['applicationDeadline'],
  contact: ['contactName', 'contactPhone', 'contactEmail'],
});

/**
 * Khung giờ lọc nhanh ở trang Tìm việc (tham số slots). Chấp nhận cả tên tiếng Việt không dấu trên URL.
 * Một tin khớp khi có ít nhất một khung giờ giao với khung lọc.
 */
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
export const TIME_SLOT_PRESETS = Object.freeze({
  morning: { days: ALL_DAYS, start: '05:00', end: '12:00' },
  afternoon: { days: ALL_DAYS, start: '12:00', end: '18:00' },
  evening: { days: ALL_DAYS, start: '18:00', end: '24:00' },
  weekend: { days: [6, 7], start: '00:00', end: '24:00' },
});
export const TIME_SLOT_ALIASES = Object.freeze({ sang: 'morning', chieu: 'afternoon', toi: 'evening', 'cuoi-tuan': 'weekend' });

export const PUBLIC_PAGE_SIZE = 12;
