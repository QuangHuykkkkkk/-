import { useCallback, useEffect, useState } from 'react';
import { getPublicCatalog } from '../../api/catalogApi';

/**
 * Cache danh mục công khai trong bộ nhớ (module-level Map): mỗi bộ (type + tham số) chỉ gọi API một lần.
 * Lỗi không được cache để lần sau thử lại được.
 */
const cache = new Map();

const keyOf = (type, params) => `${type}?${new URLSearchParams(params).toString()}`;

/** @returns {Promise<object[]>} */
export const loadCatalog = (type, params = {}) => {
  const key = keyOf(type, params);
  if (!cache.has(key)) {
    const promise = getPublicCatalog(type, params).catch((error) => {
      cache.delete(key);
      throw error;
    });
    cache.set(key, promise);
  }
  return cache.get(key);
};

/** Xoá cache (gọi sau khi Admin thêm/sửa danh mục). Bỏ trống type = xoá hết. */
export const clearCatalogCache = (type) => {
  for (const key of cache.keys()) {
    if (!type || key.startsWith(`${type}?`)) cache.delete(key);
  }
};

/**
 * Hook đọc danh mục công khai có cache.
 * @param {string} type
 * @param {Record<string, string|number>} [params]
 * @param {boolean} [enabled=true]  false = chưa tải (ví dụ chưa chọn tỉnh)
 * @returns {{ items: object[], loading: boolean, error: object|null, retry: () => void }}
 */
export function useCatalog(type, params = {}, enabled = true) {
  const key = keyOf(type, params);
  const [state, setState] = useState({ key: null, items: [], error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    loadCatalog(type, Object.fromEntries(new URLSearchParams(key.split('?')[1])))
      .then((items) => active && setState({ key, items, error: null }))
      .catch((error) => active && setState({ key, items: [], error }));
    return () => {
      active = false;
    };
  }, [type, key, enabled, attempt]);

  const retry = useCallback(() => {
    setState((prev) => ({ ...prev, key: null, error: null }));
    setAttempt((n) => n + 1);
  }, []);

  if (!enabled) return { items: [], loading: false, error: null, retry };
  const fresh = state.key === key;
  return { items: fresh ? state.items : [], loading: !fresh, error: fresh ? state.error : null, retry };
}
