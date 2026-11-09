import { useEffect } from 'react';
import { APP_NAME } from '../config';

/**
 * Đặt document.title theo mẫu "<Tên trang> | <Tên nền tảng>".
 * @param {string} [title]
 */
export default function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | ${APP_NAME}` : APP_NAME;
  }, [title]);
}
