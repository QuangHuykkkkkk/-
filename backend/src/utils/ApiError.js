/**
 * Lỗi có kèm HTTP status và mã lỗi (code) để frontend xử lý theo từng tình huống.
 * Middleware xử lý lỗi trả về: { success: false, code, message, errors?, ...details }
 *
 * @example throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng');
 * @example throw new ApiError(400, 'OTP_INVALID', 'Mã không đúng', { attemptsLeft: 3 });
 */
export default class ApiError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} code      Mã lỗi, ví dụ 'EMAIL_TAKEN'
   * @param {string} message   Thông báo tiếng Việt cho người dùng
   * @param {object} [details] Trường bổ sung đặt ở cấp cao nhất của body (attemptsLeft, lockReason…)
   * @param {object} [errors]  Lỗi theo từng trường { field: message }
   */
  constructor(statusCode, code, message, details = {}, errors = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.errors = errors;
  }
}
