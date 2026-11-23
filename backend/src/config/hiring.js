/**
 * Cấu hình quy trình tuyển dụng (Đợt 3): xử lý ứng viên, lịch phỏng vấn, đề nghị nhận việc.
 * Phạm vi kết thúc ở "Đã tuyển" — KHÔNG có ca làm, chấm công, lương, đánh giá.
 */

export const HIRING_CONFIG = Object.freeze({
  rejectReasonMax: 500,
  internalNoteMax: 5000,
  bulkMax: 100,
  /** Tối đa số đơn nạp khi lọc / sắp xếp danh sách ứng viên của một tin */
  maxApplicationsPerJob: 2000,

  interviewNoteMax: 1000,
  interviewMinMinutes: 5,
  interviewMaxMinutes: 480,
  interviewDurations: [15, 30, 45, 60],
  /** Gợi ý khung giờ: số ngày tới, số chip tối đa, không gợi ý giờ trong N phút tới */
  suggestionDays: 7,
  suggestionMax: 5,
  suggestionLeadMinutes: 120,
  /** "Vào phòng họp" bật trước giờ bắt đầu N phút */
  joinWindowMinutes: 15,
  rescheduleMaxSlots: 3,
  rescheduleMessageMax: 500,
  cancelReasonMax: 500,
  resultNoteMax: 1000,

  offerDefaultExpiresInDays: 7,
  offerMinExpiresInDays: 1,
  offerMaxExpiresInDays: 14,
  offerContentMax: 5000,
  offerConditionsMax: 3000,
  offerScheduleNoteMax: 1000,
  revokeReasonMax: 500,
  /** Dưới N giờ trước hạn → "sắp hết hạn" (đỏ / nhắc) */
  expiringHours: 24,
  /** Tin đã lưu "sắp hết hạn": còn ≤ N ngày */
  savedJobClosingDays: 3,
  /** Tin của NTD "sắp hết hạn nhận hồ sơ" */
  jobExpiringDays: 3,
});

/** Mẫu lý do từ chối ứng viên (chọn nhanh) */
export const REJECT_REASONS = Object.freeze({
  schedule_mismatch: 'Chưa phù hợp lịch',
  missing_skills: 'Thiếu kỹ năng yêu cầu',
  position_filled: 'Đã tuyển đủ',
  other: 'Khác',
});

/** Lý do sinh viên từ chối đề nghị (tuỳ chọn) */
export const OFFER_DECLINE_REASONS = Object.freeze({
  other_job: 'Đã nhận việc khác',
  schedule: 'Lịch không phù hợp',
  salary: 'Mức lương chưa phù hợp',
  other: 'Khác',
});

/** Mẫu ghi chú gửi ứng viên khi hẹn phỏng vấn */
export const INTERVIEW_NOTE_TEMPLATES = Object.freeze([
  'Mang theo CCCD bản photo.',
  'Vui lòng đến trước 10 phút.',
  'Mang theo CV bản in (nếu có).',
  'Kiểm tra micro và camera trước khi vào phòng họp.',
]);
