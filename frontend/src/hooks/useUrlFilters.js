import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Bộ lọc lưu trên URL. Đổi bộ lọc → bỏ các tham số phân trang (mặc định 'trang').
 * @param {string[]} [resetKeys]
 * @returns {{ get: (key: string) => string, set: (changes: object) => void, searchParams: URLSearchParams }}
 */
export default function useUrlFilters(resetKeys = ['trang']) {
  const [searchParams, setSearchParams] = useSearchParams();
  const get = useCallback((key) => searchParams.get(key) ?? '', [searchParams]);
  const reset = resetKeys.join(',');
  const set = useCallback(
    (changes) =>
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          reset.split(',').forEach((key) => next.delete(key));
          Object.entries(changes).forEach(([key, value]) => {
            if (value) next.set(key, value);
            else next.delete(key);
          });
          return next;
        },
        { replace: true },
      ),
    [setSearchParams, reset],
  );
  return { get, set, searchParams };
}
