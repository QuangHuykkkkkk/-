/**
 * Truy cập các class JS của Bootstrap (cùng một instance với bundle nạp trong main.jsx).
 * Component React tạo instance qua getOrCreateInstance(ref.current) trong useEffect
 * và phải dispose() khi unmount.
 */
import bootstrapBundle from 'bootstrap/dist/js/bootstrap.bundle.min.js';

export const { Modal, Offcanvas, Toast, Tooltip } = bootstrapBundle;

/**
 * Bootstrap không tự gỡ khoá cuộn trang khi instance bị dispose lúc đang mở
 * (ví dụ chuyển trang khi Offcanvas/Modal còn mở). Gọi hàm này trong cleanup.
 * @param {{ dispose: () => void }} instance
 * @param {HTMLElement|null} element
 */
export const disposeOverlay = (instance, element) => {
  const wasOpen = element?.classList.contains('show');
  instance?.dispose();
  if (wasOpen) {
    document.body.classList.remove('modal-open');
    document.body.style.removeProperty('overflow');
    document.body.style.removeProperty('padding-right');
  }
};
