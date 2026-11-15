import { useCallback, useEffect, useRef } from 'react';

/**
 * Trì hoãn gửi API để có thể "Hoàn tác": hành động chỉ thực sự chạy sau `delay` ms.
 * Rời trang khi còn hành động đang chờ → chạy ngay (không làm mất quyết định).
 *
 * @param {number} [delay=5000]
 * @returns {{ schedule: (key: string|number, run: () => Promise<any>, onError?: (err) => void) => void,
 *             cancel: (key: string|number) => boolean,
 *             isPending: (key: string|number) => boolean }}
 */
export default function useDeferredActions(delay = 5000) {
  const pending = useRef(new Map());

  const execute = useCallback(async (key) => {
    const entry = pending.current.get(key);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.current.delete(key);
    try {
      await entry.run();
    } catch (error) {
      entry.onError?.(error);
    }
  }, []);

  const schedule = useCallback(
    (key, run, onError) => {
      const timer = setTimeout(() => execute(key), delay);
      pending.current.set(key, { timer, run, onError });
    },
    [delay, execute],
  );

  const cancel = useCallback((key) => {
    const entry = pending.current.get(key);
    if (!entry) return false;
    clearTimeout(entry.timer);
    pending.current.delete(key);
    return true;
  }, []);

  const isPending = useCallback((key) => pending.current.has(key), []);

  // Rời trang: gửi ngay các quyết định đang chờ
  useEffect(() => {
    const map = pending.current;
    return () => {
      for (const key of [...map.keys()]) execute(key);
    };
  }, [execute]);

  return { schedule, cancel, isPending };
}
