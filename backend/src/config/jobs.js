/**
 * Cấu hình đăng tin tuyển dụng.
 */

export const JOB_LIMITS = Object.freeze({
  titleMin: 10,
  titleMax: 200,
  descriptionMin: 50,
  descriptionMax: 5000,
  textMax: 3000,
  vacanciesMax: 100,
  skillsMax: 10,
  /** Hạn nộp hồ sơ: từ ngày mai đến tối đa N ngày */
  deadlineMaxDays: 60,
  /** Mỗi ca dài 1–12 giờ */
  shiftMinMinutes: 60,
  shiftMaxMinutes: 12 * 60,
  /** Số tin đang hoạt động (chờ duyệt / đang tuyển / tạm dừng) tối đa của một nhà tuyển dụng */
  maxActivePosts: 20,
  /** Số lần gửi đăng tin tối đa trong 24 giờ */
  maxSubmissionsPerDay: 10,
});

/**
 * Lương tối thiểu — dùng mức THẤP NHẤT (vùng IV) để chặn tin trả dưới mức luật định ở mọi vùng.
 * Nguồn: Nghị định 293/2025/NĐ-CP, áp dụng từ 01/01/2026 (vùng IV: 3.700.000 đ/tháng, 17.800 đ/giờ).
 * Cập nhật khi Nhà nước điều chỉnh lương tối thiểu.
 */
export const MIN_WAGE = Object.freeze({
  HOURLY: 17800,
  DAILY: 17800 * 8,
  MONTHLY: 3700000,
});

/** Trần lương hợp lệ (chặn nhập nhầm) */
export const MAX_WAGE = Object.freeze({
  HOURLY: 1000000,
  DAILY: 5000000,
  MONTHLY: 100000000,
});

/** Lương cao bất thường với việc bán thời gian của sinh viên → cần admin xem ("việc nhẹ lương cao") */
export const SUSPICIOUS_WAGE = Object.freeze({
  HOURLY: 150000,
  DAILY: 1000000,
  MONTHLY: 15000000,
});

/** Tổng giờ làm / tuần vượt mức này → cảnh báo (ảnh hưởng việc học) */
export const MAX_WEEKLY_HOURS = 30;

/** Ca làm ngoài khung giờ này → cảnh báo làm đêm */
export const NIGHT_SHIFT = Object.freeze({ start: '22:00', end: '06:00' });
