import { useEffect } from 'react';

/**
 * Đặt nội dung thẻ <meta name="description"> (tạo thẻ nếu chưa có); trả lại nội dung cũ khi rời trang.
 * @param {string} [content]
 */
export default function useMetaDescription(content) {
  useEffect(() => {
    if (!content) return undefined;
    let tag = document.querySelector('meta[name="description"]');
    if (!tag) {
      tag = document.createElement('meta');
      tag.setAttribute('name', 'description');
      document.head.appendChild(tag);
    }
    const previous = tag.getAttribute('content');
    tag.setAttribute('content', content);
    return () => {
      if (previous === null) tag.removeAttribute('content');
      else tag.setAttribute('content', previous);
    };
  }, [content]);
}
