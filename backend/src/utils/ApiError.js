// Lỗi có kèm HTTP status, được middleware xử lý lỗi trả về cho client
export default class ApiError extends Error {
  constructor(statusCode, message, errors = null) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
  }
}
