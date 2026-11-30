import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Ngữ cảnh của request hiện tại (IP, trình duyệt, người dùng) để service ghi nhật ký / phiên đăng nhập
 * mà không phải truyền `req` qua từng hàm. Ngoài request (tác vụ định kỳ) → ngữ cảnh trống = "Hệ thống".
 */

const storage = new AsyncLocalStorage();

const clip = (value, max) => (value ? String(value).slice(0, max) : null);

/** Đặt SAU các middleware đọc body (stream có thể làm mất ngữ cảnh) */
export const requestContext = (req, res, next) =>
  storage.run({ ip: clip(req.ip, 64), userAgent: clip(req.get('user-agent'), 255), user: null }, next);

export const currentContext = () => storage.getStore() ?? { ip: null, userAgent: null, user: null };

/** Middleware xác thực gọi sau khi biết người dùng */
export const setContextUser = (user) => {
  const store = storage.getStore();
  if (store) store.user = user;
};
