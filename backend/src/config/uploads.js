import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Tệp tải lên (Đợt 1).
 *  - uploads/public/  : logo — phục vụ tĩnh tại /uploads/public/...
 *  - uploads/private/ : giấy tờ xác minh — KHÔNG phục vụ tĩnh, chỉ xem qua link có chữ ký, có hạn.
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const UPLOAD_ROOT = path.resolve(__dirname, '../../uploads');
export const PUBLIC_DIR = 'public';
export const PRIVATE_DIR = 'private';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** purpose (API) → quy tắc */
export const UPLOAD_RULES = Object.freeze({
  logo: { db: 'LOGO', visibility: PUBLIC_DIR, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'] },
  verification_document: {
    db: 'VERIFICATION_DOCUMENT',
    visibility: PRIVATE_DIR,
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
  },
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
