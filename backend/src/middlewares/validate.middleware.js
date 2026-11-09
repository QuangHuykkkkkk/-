import ApiError from '../utils/ApiError.js';

/**
 * validator(body) trả về object lỗi { field: message }; rỗng nghĩa là hợp lệ.
 * Lỗi → 400 { code: 'VALIDATION_ERROR', errors: { field: message } }
 */
const validate = (validator) => (req, res, next) => {
  const errors = validator(req.body ?? {});
  if (Object.keys(errors).length > 0) {
    return next(new ApiError(400, 'VALIDATION_ERROR', Object.values(errors)[0], {}, errors));
  }
  next();
};

export default validate;
