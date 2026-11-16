import multer from 'multer';
import { MAX_UPLOAD_BYTES } from '../config/uploads.js';
import { validationError } from '../utils/http.js';

/**
 * Nhận 1 tệp multipart vào bộ nhớ (req.file.buffer) — service tự kiểm tra loại tệp rồi mới ghi đĩa.
 * Vượt 10 MB → 422 FILE_TOO_LARGE { fields: { file } }.
 */
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
});

export const singleFile =
  (field = 'file') =>
  (req, res, next) => {
    memoryUpload.single(field)(req, res, (error) => {
      if (!error) return next();
      if (error.code === 'LIMIT_FILE_SIZE') {
        const err = validationError({ [field]: 'Tệp vượt quá 10 MB' }, 'Tệp vượt quá 10 MB');
        err.code = 'FILE_TOO_LARGE';
        return next(err);
      }
      if (error instanceof multer.MulterError) {
        return next(validationError({ [field]: 'Tệp tải lên không hợp lệ' }));
      }
      return next(error);
    });
  };
