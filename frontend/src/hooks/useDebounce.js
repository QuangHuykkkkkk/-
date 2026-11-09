import { useEffect, useState } from 'react';

/**
 * Trả về giá trị sau khi ngừng thay đổi `delay` ms (mặc định 300ms — ô tìm kiếm, kiểm tra trùng tên).
 * @template T
 * @param {T} value
 * @param {number} [delay=300]
 * @returns {T}
 */
export default function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}
