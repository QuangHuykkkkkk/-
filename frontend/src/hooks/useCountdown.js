import { useCallback, useEffect, useState } from 'react';

/**
 * Đếm ngược theo giây (dùng cho "Gửi lại mã sau 60 giây").
 * Interval được dọn dẹp khi về 0 hoặc khi unmount.
 * @param {number} [initialSeconds=0]
 * @returns {[number, (seconds: number) => void]} [số giây còn lại, hàm bắt đầu đếm]
 */
export default function useCountdown(initialSeconds = 0) {
  const [endsAt, setEndsAt] = useState(() => (initialSeconds > 0 ? Date.now() + initialSeconds * 1000 : 0));
  const [remaining, setRemaining] = useState(initialSeconds);

  useEffect(() => {
    if (!endsAt) return undefined;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) setEndsAt(0);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endsAt]);

  const start = useCallback((seconds) => {
    setRemaining(seconds);
    setEndsAt(seconds > 0 ? Date.now() + seconds * 1000 : 0);
  }, []);

  return [remaining, start];
}
