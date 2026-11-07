import ApiError from '../utils/ApiError.js';

export const notFound = (req, res, next) => {
  next(new ApiError(404, 'Không tìm thấy đường dẫn ' + req.originalUrl));
};

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  // JSON gửi lên bị sai cú pháp
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'JSON không hợp lệ', data: null });
  }

  const statusCode = err instanceof ApiError ? err.statusCode : 500;
  if (statusCode === 500) console.error(err);

  res.status(statusCode).json({
    success: false,
    message: statusCode === 500 ? 'Lỗi máy chủ' : err.message,
    errors: err.errors ?? undefined,
    data: null,
  });
};
