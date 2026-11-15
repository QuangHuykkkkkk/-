import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Gọi API khi mount và mỗi khi deps thay đổi.
 * Khi tải lại, dữ liệu cũ được giữ nguyên (tránh nháy giao diện); response cũ về muộn bị bỏ qua.
 *
 * @template T
 * @param {() => Promise<T>} fn
 * @param {any[]} [deps=[]]
 * @returns {{ data: T|null, loading: boolean, error: object|null, reload: () => void, setData: Function }}
 */
export default function useFetch(fn, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [version, setVersion] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fnRef
      .current()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // deps do nơi gọi truyền vào
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  return { data, loading, error, reload, setData };
}
