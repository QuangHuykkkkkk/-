import multer from 'multer';
import { UPLOAD_LIMITS } from '../config/verification.js';
import ApiError from '../utils/ApiError.js';

/**
 * Nhận file multipart/form-data vào bộ nhớ (không ghi đĩa) để kiểm tra trước khi lưu.
 * Chỉ nhận ảnh JPG/PNG/WEBP; vượt dung lượng / sai định dạng → 400 với mã lỗi rõ ràng.
 *
 * @param {{ name: string, maxCount?: number }[]} fields
 */
export const uploadImages = (fields) => {
  const handler = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: UPLOAD_LIMITS.maxFileSizeBytes, files: 10, fields: 20 },
    fileFilter: (req, file, cb) => {
      if (UPLOAD_LIMITS.mimeTypes.includes(file.mimetype)) return cb(null, true);
      return cb(new ApiError(400, 'INVALID_FILE_TYPE', 'Chỉ nhận ảnh JPG, PNG hoặc WEBP', { field: file.fieldname }));
    },
  }).fields(fields);

  return (req, res, next) =>
    handler(req, res, (error) => {
      if (!error) return next();
      if (error instanceof ApiError) return next(error);
      if (error.code === 'LIMIT_FILE_SIZE') {
        const mb = Math.round(UPLOAD_LIMITS.maxFileSizeBytes / 1024 / 1024);
        return next(new ApiError(400, 'FILE_TOO_LARGE', `Mỗi ảnh tối đa ${mb}MB`, { field: error.field }));
      }
      return next(new ApiError(400, 'UPLOAD_ERROR', 'Không tải lên được file', { field: error.field }));
    });
};

/** Lấy file đầu tiên của một trường (req.files[name][0]) */
export const fileOf = (req, name) => req.files?.[name]?.[0] ?? null;
