import { useEffect, useRef } from 'react';

/**
 * Gọi fn mỗi `ms` khi tab đang hiển thị; mở lại tab sau khi quá hạn → gọi ngay.
 * @param {() => void} fn
 * @param {number} ms
 * @param {boolean} [enabled=true]
 */
export default function usePolling(fn, ms, enabled = true) {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!enabled) return undefined;
    let last = Date.now();
    const run = () => {
      if (document.hidden) return;
      last = Date.now();
      fnRef.current();
    };
    const timer = setInterval(run, ms);
    const onVisible = () => {
      if (!document.hidden && Date.now() - last >= ms) run();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ms, enabled]);
}
