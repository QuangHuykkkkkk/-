/**
 * Xác minh nhà tuyển dụng (Đợt 1 — Bước 2).
 * Giấy tờ bắt buộc thay đổi theo loại hình; khoá (key) khớp frontend.
 */

export const VERIFICATION_REQUIREMENTS = Object.freeze({
  company: [
    { key: 'business_license', label: 'Giấy phép đăng ký kinh doanh' },
    { key: 'representative_id', label: 'CCCD người đại diện' },
  ],
  household: [
    { key: 'household_certificate', label: 'Giấy chứng nhận đăng ký hộ kinh doanh' },
    { key: 'representative_id', label: 'CCCD người đại diện' },
  ],
  individual: [
    { key: 'id_front', label: 'CCCD mặt trước' },
    { key: 'id_back', label: 'CCCD mặt sau' },
  ],
});

/** Hiển thị ở trang trạng thái khi đang chờ duyệt */
export const VERIFICATION_CONFIG = Object.freeze({
  slaText: process.env.VERIFICATION_SLA_TEXT || '1–2 ngày làm việc',
});

/** Trường Admin có thể đánh dấu cần sửa (ngoài documents.<key>) */
export const FLAGGABLE_FIELDS = Object.freeze([
  'employerType', 'legalName', 'taxCode', 'registeredLocation', 'addressLine',
  'representativeName', 'representativeTitle', 'idNumber',
]);
