import { useEffect, useState } from 'react';

/** Thời điểm hiện tại, tự cập nhật mỗi `intervalMs` (mặc định 30 giây) — cho nút bật/tắt theo giờ */
export default function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
