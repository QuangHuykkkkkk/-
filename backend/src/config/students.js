/**
 * Cấu hình khu sinh viên (Đợt 2): hồ sơ, CV, lịch rảnh, ứng tuyển, việc đã lưu.
 */

export const STUDENT_CONFIG = Object.freeze({
  maxSkills: 20,
  maxExperiences: 20,
  /** CV đang dùng (chưa lưu trữ) tối đa */
  maxActiveCvs: 5,
  maxPreferredLocations: 5,
  maxPreferredIndustries: 5,
  bioMax: 1000,
  coverMessageMax: 500,
  withdrawNoteMax: 300,
  maxAvailabilitySlots: 60,
  /** Lịch rảnh cập nhật lần cuối quá số ngày này → nhắc kiểm tra theo học kỳ */
  availabilityStaleDays: 120,
  maxSavedJobs: 300,
  /** "Sắp hết hạn": còn ≤ N ngày */
  expiringDays: 3,
  /** Được nộp lại sau khi rút đơn / từ chối đề nghị */
  allowReapplyAfterWithdraw: true,
  /** Được nộp lại sau khi NTD đánh giá "Không phù hợp" */
  allowReapplyAfterRejection: true,
});

/**
 * Các mục tính mức hoàn thiện hồ sơ (tổng trọng số = 100).
 * section = thẻ trên trang Hồ sơ để frontend cuộn tới và mở chế độ sửa.
 */
export const COMPLETENESS_ITEMS = Object.freeze([
  { key: 'basic', section: 'basic', weight: 15, label: 'Thêm họ tên và số điện thoại', benefit: 'bắt buộc để ứng tuyển' },
  { key: 'avatar', section: 'basic', weight: 5, label: 'Thêm ảnh đại diện', benefit: 'hồ sơ trông tin cậy hơn với nhà tuyển dụng' },
  { key: 'education', section: 'education', weight: 15, label: 'Thêm trường và chuyên ngành', benefit: 'bắt buộc để ứng tuyển' },
  { key: 'bio', section: 'bio', weight: 10, label: 'Viết vài dòng giới thiệu', benefit: 'giúp nhà tuyển dụng hiểu bạn nhanh hơn' },
  { key: 'skills', section: 'skills', weight: 15, label: 'Thêm kỹ năng', benefit: 'giúp đề xuất việc chính xác hơn' },
  { key: 'experiences', section: 'experiences', weight: 5, label: 'Thêm kinh nghiệm hoặc hoạt động', benefit: 'CLB, tình nguyện cũng được tính' },
  { key: 'cvs', section: 'cvs', weight: 10, label: 'Tải lên CV', benefit: 'gửi kèm đơn chỉ với một lần bấm' },
  { key: 'preferences', section: 'preferences', weight: 10, label: 'Chọn khu vực và ngành mong muốn', benefit: 'nhận gợi ý việc gần bạn' },
  { key: 'availability', section: 'availability', weight: 15, label: 'Khai lịch rảnh trong tuần', benefit: 'lọc được việc hợp lịch học' },
]);

/** Trường tối thiểu để ứng tuyển (PROFILE_INCOMPLETE.missing) */
export const REQUIRED_FOR_APPLY = Object.freeze(['fullName', 'phone', 'schoolName', 'availability']);

/** Lý do rút đơn (radio mẫu) */
export const WITHDRAW_REASONS = Object.freeze({
  found_other_job: 'Đã tìm được việc khác',
  schedule_changed: 'Lịch học thay đổi',
  not_suitable: 'Không còn phù hợp',
  other: 'Khác',
});

/** Trọng số điểm phù hợp (chỉ để tham khảo) */
export const MATCH_WEIGHTS = Object.freeze({ skill: 35, schedule: 30, location: 15, industry: 10, profile: 10 });

/** Gợi ý ô "Trường" (GET /catalog/schools?q=) — sinh viên vẫn gõ tự do được */
export const SCHOOLS = Object.freeze([
  'Đại học Quốc gia Hà Nội',
  'Trường Đại học Bách khoa Hà Nội',
  'Trường Đại học Kinh tế Quốc dân',
  'Trường Đại học Ngoại thương',
  'Học viện Ngân hàng',
  'Học viện Tài chính',
  'Học viện Công nghệ Bưu chính Viễn thông',
  'Trường Đại học Thương mại',
  'Trường Đại học Sư phạm Hà Nội',
  'Trường Đại học Công nghiệp Hà Nội',
  'Trường Đại học Hà Nội',
  'Trường Đại học FPT',
  'Trường Đại học Phenikaa',
  'Đại học Quốc gia TP. Hồ Chí Minh',
  'Trường Đại học Bách khoa – ĐHQG TP.HCM',
  'Trường Đại học Khoa học Tự nhiên – ĐHQG TP.HCM',
  'Trường Đại học Khoa học Xã hội và Nhân văn – ĐHQG TP.HCM',
  'Trường Đại học Công nghệ Thông tin – ĐHQG TP.HCM',
  'Trường Đại học Kinh tế – Luật – ĐHQG TP.HCM',
  'Trường Đại học Kinh tế TP. Hồ Chí Minh',
  'Trường Đại học Sư phạm Kỹ thuật TP. Hồ Chí Minh',
  'Trường Đại học Sư phạm TP. Hồ Chí Minh',
  'Trường Đại học Tôn Đức Thắng',
  'Trường Đại học Văn Lang',
  'Trường Đại học Hoa Sen',
  'Trường Đại học Công nghiệp TP. Hồ Chí Minh',
  'Trường Đại học Ngân hàng TP. Hồ Chí Minh',
  'Trường Đại học Mở TP. Hồ Chí Minh',
  'Trường Đại học RMIT Việt Nam',
  'Trường Đại học Nguyễn Tất Thành',
  'Trường Đại học Bách khoa – Đại học Đà Nẵng',
  'Trường Đại học Kinh tế – Đại học Đà Nẵng',
  'Trường Đại học Duy Tân',
  'Trường Đại học Cần Thơ',
  'Trường Đại học Huế',
]);
