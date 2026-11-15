import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Cấu hình xác minh nhà tuyển dụng (eKYC tự xây dựng).
 * Các ngưỡng chỉnh được qua biến môi trường — xem .env.example.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const num = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

/** Thư mục lưu file riêng tư (ngoài thư mục uploads công khai, đã có trong .gitignore) */
export const STORAGE_DIR = path.resolve(__dirname, '../../storage');

export const UPLOAD_LIMITS = Object.freeze({
  maxFileSizeBytes: num(process.env.VERIFICATION_MAX_FILE_MB, 8) * 1024 * 1024,
  mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
});

/** Ngưỡng chất lượng ảnh. Độ nét = phương sai Laplacian trên ảnh xám thu về rộng 1000px. */
export const IMAGE_QUALITY = Object.freeze({
  document: { minShortSide: 800, minSharpness: num(process.env.VERIFICATION_MIN_SHARPNESS, 60) },
  identityCard: { minShortSide: 500, minSharpness: num(process.env.VERIFICATION_MIN_SHARPNESS, 60) },
  photo: { minShortSide: 480, minSharpness: 25 },
  selfie: { minShortSide: 360, minSharpness: 15 },
  minBrightness: 45,
  maxBrightness: 248,
  /** Tỉ lệ điểm ảnh gần trắng tuyệt đối tối đa (lóa đèn flash) */
  maxGlareRatio: 0.2,
});

export const FACE_CONFIG = Object.freeze({
  /** 'local' = thư viện face-api chạy trên server. Đổi sang nhà cung cấp eKYC khi tích hợp (xem services/verification/face.js) */
  provider: process.env.FACE_PROVIDER || 'local',
  /** Khoảng cách descriptor: ≤ match → khớp; ≤ review → cần admin xem kỹ; lớn hơn → không khớp */
  matchDistance: num(process.env.FACE_MATCH_DISTANCE, 0.5),
  reviewDistance: num(process.env.FACE_REVIEW_DISTANCE, 0.6),
  /** Vị trí mũi so với hai bên má (0..1): nhìn thẳng ≈ 0.5 */
  frontYaw: [0.38, 0.62],
  turnedYaw: 0.36,
  livenessTtlSeconds: num(process.env.LIVENESS_TTL_SECONDS, 180),
  maxLivenessSessionsPerDay: num(process.env.LIVENESS_MAX_PER_DAY, 15),
});

export const TAX_LOOKUP = Object.freeze({
  /** 'vietqr' (miễn phí, dữ liệu tổng hợp từ Cục Thuế) | 'none' (bỏ qua tra cứu) */
  provider: process.env.TAX_LOOKUP_PROVIDER || 'vietqr',
  timeoutMs: 8000,
  cacheHours: 24,
});

/**
 * Mọi nhà tuyển dụng phải xác minh CẢ HAI: giấy phép kinh doanh (đơn vị có thật, đang hoạt động)
 * VÀ danh tính người đại diện (CCCD + khuôn mặt). Ảnh nơi làm việc là tuỳ chọn.
 */
export const REQUIRED_DOCUMENTS = Object.freeze({
  COMPANY: ['businessLicense', 'idFront', 'idBack'],
  STORE: ['businessLicense', 'idFront', 'idBack'],
  INDIVIDUAL: ['businessLicense', 'idFront', 'idBack'],
});

/** Phiên quét khuôn mặt sau khi xác thực thành công được giữ thêm N phút để người dùng hoàn tất và gửi hồ sơ */
export const FACE_RESULT_TTL_MINUTES = 15;

/** Nhà cung cấp email miễn phí — email liên hệ dùng tên miền riêng được cộng điểm tin cậy */
export const FREE_EMAIL_DOMAINS = Object.freeze([
  'gmail.com',
  'yahoo.com',
  'yahoo.com.vn',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
  'live.com',
  'proton.me',
  'protonmail.com',
]);
