import ApiError from '../utils/ApiError.js';

// validator(body) trả về object lỗi { field: message }; rỗng nghĩa là hợp lệ
const validate = (validator) => (req, res, next) => {
  const errors = validator(req.body ?? {});
  if (Object.keys(errors).length > 0) {
    return next(new ApiError(400, 'Dữ liệu không hợp lệ', errors));
  }
  next();
};

export default validate;
