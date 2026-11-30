import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Tệp tải lên (Đợt 1).
 *  - uploads/public/  : logo, ảnh đại diện — phục vụ tĩnh tại /uploads/public/...
 *  - uploads/private/ : giấy tờ xác minh, CV — KHÔNG phục vụ tĩnh, chỉ xem qua link có chữ ký, có hạn.
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const UPLOAD_ROOT = path.resolve(__dirname, '../../uploads');
export const PUBLIC_DIR = 'public';
export const PRIVATE_DIR = 'private';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * purpose (API) → quy tắc. roles: vai trò được tải loại tệp này (không khai báo = mọi người dùng đã đăng nhập).
 *  - avatar (Đợt 2): ảnh đại diện sinh viên, công khai
 *  - report_evidence (Đợt 4): bằng chứng báo cáo vi phạm, riêng tư (chỉ người gửi và Admin xem)
 *  - cv (Đợt 2): CV sinh viên, chỉ PDF, riêng tư
 */
export const UPLOAD_RULES = Object.freeze({
  logo: { db: 'LOGO', visibility: PUBLIC_DIR, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'] },
  verification_document: {
    db: 'VERIFICATION_DOCUMENT',
    visibility: PRIVATE_DIR,
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
  },
  avatar: { db: 'AVATAR', visibility: PUBLIC_DIR, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], roles: ['student'] },
  report_evidence: {
    db: 'REPORT_EVIDENCE',
    visibility: PRIVATE_DIR,
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    roles: ['student', 'employer'],
  },
  cv: { db: 'CV', visibility: PRIVATE_DIR, mimeTypes: ['application/pdf'], roles: ['student'] },
});

/** Tên loại tệp trong thông báo lỗi */
export const MIME_LABELS = Object.freeze({
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'application/pdf': 'PDF',
});

export const MIME_EXTENSIONS = Object.freeze({
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
});

/** Thời hạn link xem tài liệu riêng tư (giây) */
export const VIEW_URL_TTL_SECONDS = Number(process.env.FILE_VIEW_URL_TTL_SECONDS) || 300;

/** Địa chỉ gốc của backend để dựng URL tuyệt đối (frontend chạy ở cổng khác) */
export const appUrl = () => (process.env.APP_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/+$/, '');
