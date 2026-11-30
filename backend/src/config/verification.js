/**
 * Xác minh nhà tuyển dụng (Đợt 1 — Bước 2).
 * Giấy tờ bắt buộc thay đổi theo loại hình; khoá (key) khớp frontend.
 */

/** Ảnh do bước "Xác thực CCCD" (eKYC) tạo ra — bắt buộc với mọi loại hình */
export const EKYC_DOCUMENTS = Object.freeze([
  { key: 'id_front', label: 'CCCD mặt trước' },
  { key: 'id_back', label: 'CCCD mặt sau' },
  { key: 'face_photo', label: 'Ảnh khuôn mặt (quét trực tiếp)' },
]);

export const EKYC_DOCUMENT_KEYS = Object.freeze(EKYC_DOCUMENTS.map((d) => d.key));

/** Ảnh eKYC: chỉ JPG/PNG, tối đa 1 MB (frontend tự nén trước khi tải lên) */
export const EKYC_IMAGE_MAX_BYTES = 1024 * 1024;
export const EKYC_IMAGE_TYPES = Object.freeze(['image/jpeg', 'image/png']);

/** Liveness: các thử thách hợp lệ và số thử thách tối thiểu phải hoàn thành */
export const EKYC_CHALLENGES = Object.freeze(['left', 'right', 'up', 'down']);
export const EKYC_MIN_CHALLENGES = 4;
/** Ngưỡng khoảng cách đặc trưng khuôn mặt (face-api.js, Euclid) — nhỏ hơn = giống hơn */
export const EKYC_FACE_MAX_DISTANCE = 0.6;
export const EKYC_MIN_AGE = 18;

export const VERIFICATION_REQUIREMENTS = Object.freeze({
  company: [{ key: 'business_license', label: 'Giấy phép đăng ký kinh doanh' }, ...EKYC_DOCUMENTS],
  household: [{ key: 'household_certificate', label: 'Giấy chứng nhận đăng ký hộ kinh doanh' }, ...EKYC_DOCUMENTS],
  individual: [...EKYC_DOCUMENTS],
});

/** Nhãn giấy tờ của các lần gửi cũ (trước khi có eKYC) */
export const LEGACY_DOCUMENT_LABELS = Object.freeze({
  representative_id: 'CCCD người đại diện',
});

/** Hiển thị ở trang trạng thái khi đang chờ duyệt */
export const VERIFICATION_CONFIG = Object.freeze({
  slaText: process.env.VERIFICATION_SLA_TEXT || '1–2 ngày làm việc',
  ekyc: {
    imageMaxBytes: EKYC_IMAGE_MAX_BYTES,
    minChallenges: EKYC_MIN_CHALLENGES,
    faceMaxDistance: EKYC_FACE_MAX_DISTANCE,
    minAge: EKYC_MIN_AGE,
  },
});

/** Trường Admin có thể đánh dấu cần sửa (ngoài documents.<key>) */
export const FLAGGABLE_FIELDS = Object.freeze([
  'employerType', 'legalName', 'taxCode', 'registeredLocation', 'addressLine',
  'representativeName', 'representativeTitle', 'idNumber', 'ekyc',
]);
