import { useEffect, useRef, useState } from 'react';
import useDebounce from './useDebounce';

/**
 * Ô tìm kiếm ghi từ khoá lên URL sau khi ngừng gõ 300ms.
 * @param {string} q từ khoá hiện có trên URL
 * @param {(q: string) => void} onSearch ghi từ khoá (đã cắt khoảng trắng hai đầu) lên URL
 * @returns {[string, (text: string) => void]}
 */
export default function useSearchInput(q, onSearch) {
  const [text, setText] = useState(q);
  const debounced = useDebounce(text.trim(), 300);
  const synced = useRef(q);

  // Chỉ chép URL vào ô khi URL đổi từ bên ngoài (Back/Forward, xoá bộ lọc),
  // nếu chép cả lần tự ghi thì dấu cách cuối đang gõ dở sẽ bị mất
  useEffect(() => {
    if (q === synced.current) return;
    synced.current = q;
    setText(q);
  }, [q]);

  // Không phụ thuộc q: khi q đổi từ bên ngoài, `debounced` vẫn là từ khoá cũ và sẽ ghi đè lại URL
  useEffect(() => {
    if (debounced === q) return;
    synced.current = debounced;
    onSearch(debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  return [text, setText];
}
