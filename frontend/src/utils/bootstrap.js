/**
 * Truy cập các class JS của Bootstrap (cùng một instance với bundle nạp trong main.jsx).
 * Component React tạo instance qua getOrCreateInstance(ref.current) trong useEffect
 * và phải dispose() khi unmount.
 */
import bootstrapBundle from 'bootstrap/dist/js/bootstrap.bundle.min.js';

export const { Modal, Offcanvas, Popover, ScrollSpy, Toast, Tooltip } = bootstrapBundle;

/** Thời gian chuyển cảnh dài nhất của Modal/Offcanvas (ms) + dự phòng */
const TRANSITION_MS = 500;

/** Gỡ khoá cuộn trang và backdrop sót lại — chỉ khi không còn modal/offcanvas nào đang mở */
const resetBody = () => {
  if (document.querySelector('.modal.show, .offcanvas.show')) return;
  document.body.classList.remove('modal-open');
  document.body.style.removeProperty('overflow');
  document.body.style.removeProperty('padding-right');
  document.querySelectorAll('.modal-backdrop, .offcanvas-backdrop').forEach((el) => el.remove());
};

/**
 * Huỷ instance Modal/Offcanvas khi component unmount.
 * Nếu đang mở hoặc đang chuyển cảnh (ví dụ chuyển trang ngay sau khi bấm xác nhận), Bootstrap còn callback
 * chờ chạy trên instance — dispose ngay sẽ lỗi "Cannot read properties of null" và để trang bị khoá cuộn.
 * Khi đó: đóng trước, đợi hết chuyển cảnh rồi mới dispose và gỡ khoá cuộn.
 * @param {{ dispose: () => void, hide: () => void }} instance
 * @param {HTMLElement|null} element
 */
export const disposeOverlay = (instance, element) => {
  if (!instance) return;
  // Offcanvas (5.3) đánh dấu chuyển cảnh bằng lớp .showing / .hiding thay cho _isTransitioning
  const busy =
    element?.classList.contains('show') ||
    element?.classList.contains('showing') ||
    element?.classList.contains('hiding') ||
    instance._isShown ||
    instance._isTransitioning;
  if (!busy) {
    instance.dispose();
    return;
  }
  try {
    instance.hide();
  } catch {
    /* đang chuyển cảnh: callback của Bootstrap sẽ tự hoàn tất */
  }
  setTimeout(() => {
    try {
      instance.dispose();
    } catch {
      /* đã được dọn */
    }
    resetBody();
  }, TRANSITION_MS);
};
