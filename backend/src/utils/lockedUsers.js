/**
 * Danh sách tài khoản vừa bị khoá trong phiên chạy server.
 * Access token (JWT) còn hạn tối đa 15 phút sau khi khoá; middleware authenticate kiểm tra danh sách này
 * để chặn ngay lập tức mà không phải truy vấn CSDL ở mọi request. Refresh token đã bị thu hồi khi khoá.
 */
const locked = new Set();

export const markLocked = (userId) => locked.add(Number(userId));
export const markUnlocked = (userId) => locked.delete(Number(userId));
export const isLocked = (userId) => locked.has(Number(userId));
