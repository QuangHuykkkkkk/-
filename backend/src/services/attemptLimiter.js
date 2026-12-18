/**
 * Đếm số lần thử thất bại theo khoá (email, IP…) trong cửa sổ thời gian, lưu trong bộ nhớ tiến trình.
 * Không cần bảng CSDL; khởi động lại server thì bộ đếm về 0. Chạy nhiều tiến trình → mỗi tiến trình đếm riêng.
 */
export const createAttemptLimiter = ({ max, windowMs, blockMs = windowMs, maxKeys = 50_000 }) => {
  /** key → { count, firstAt, blockedUntil } */
  const entries = new Map();

  const prune = (now) => {
    for (const [key, e] of entries) {
      if (e.blockedUntil <= now && now - e.firstAt > windowMs) entries.delete(key);
    }
  };

  return {
    /** Số giây còn bị chặn (0 = được thử) */
    retryAfter(key, now = Date.now()) {
      const e = entries.get(key);
      if (!e) return 0;
      if (e.blockedUntil > now) return Math.ceil((e.blockedUntil - now) / 1000);
      if (now - e.firstAt > windowMs) entries.delete(key);
      return 0;
    },
    /** Ghi một lần thất bại. @returns số giây bị chặn nếu vừa chạm ngưỡng, ngược lại 0 */
    fail(key, now = Date.now()) {
      if (entries.size >= maxKeys) prune(now);
      let e = entries.get(key);
      if (!e || now - e.firstAt > windowMs) {
        e = { count: 0, firstAt: now, blockedUntil: 0 };
        entries.set(key, e);
      }
      e.count += 1;
      if (e.count >= max) {
        e.blockedUntil = now + blockMs;
        e.count = 0;
        e.firstAt = now;
        return Math.ceil(blockMs / 1000);
      }
      return 0;
    },
    reset(key) {
      entries.delete(key);
    },
  };
};
