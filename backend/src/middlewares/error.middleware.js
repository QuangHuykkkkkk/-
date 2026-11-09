import ApiError from '../utils/ApiError.js';

export const notFound = (req, res, next) => {
  next(new ApiError(404, 'NOT_FOUND', `Không tìm thấy đường dẫn ${req.method} ${req.originalUrl}`));
};

/**
 * Trả lỗi theo định dạng thống nhất:
 * { success: false, code, message, errors?, ...details }
 */
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, code: 'INVALID_JSON', message: 'JSON không hợp lệ' });
  }

  if (!(err instanceof ApiError)) {
    console.error(err);
    return res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: 'Lỗi máy chủ' });
  }

  const body = { success: false, code: err.code, message: err.message, ...err.details };
  if (err.errors) body.errors = err.errors;
  return res.status(err.statusCode).json(body);
};
