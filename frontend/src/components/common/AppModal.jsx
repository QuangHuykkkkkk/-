import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import vi from '../../i18n/vi';
import { disposeOverlay, Modal } from '../../utils/bootstrap';

/**
 * Modal Bootstrap điều khiển bằng prop `show` (dùng cho form Thêm/Sửa…).
 * Esc / bấm nền / nút × → gọi onHide. Khi `busy` thì không cho đóng.
 *
 * @param {object} props
 * @param {boolean} props.show
 * @param {string} props.title
 * @param {() => void} props.onHide
 * @param {React.ReactNode} props.children   Nội dung modal-body
 * @param {React.ReactNode} [props.footer]   Nội dung modal-footer (nút)
 * @param {'sm'|'lg'|'xl'} [props.size]
 * @param {boolean} [props.busy=false]
 */
export default function AppModal({ show, title, onHide, children, footer, size, busy = false }) {
  const ref = useRef(null);
  const instanceRef = useRef(null);
  const showRef = useRef(show);
  const busyRef = useRef(busy);
  const onHideRef = useRef(onHide);
  const titleId = useId();

  showRef.current = show;
  busyRef.current = busy;
  onHideRef.current = onHide;

  useEffect(() => {
    const element = ref.current;
    const instance = Modal.getOrCreateInstance(element, { backdrop: true, keyboard: true });
    instanceRef.current = instance;
    const handleHide = (event) => {
      if (busyRef.current && showRef.current) event.preventDefault();
    };
    const handleHidden = () => {
      if (showRef.current) onHideRef.current?.();
    };
    // Yêu cầu đóng đến khi modal còn đang mở dần (Bootstrap bỏ qua) → đóng ngay khi mở xong
    const handleShown = () => {
      if (!showRef.current) instance.hide();
    };
    element.addEventListener('hide.bs.modal', handleHide);
    element.addEventListener('hidden.bs.modal', handleHidden);
    element.addEventListener('shown.bs.modal', handleShown);
    return () => {
      element.removeEventListener('hide.bs.modal', handleHide);
      element.removeEventListener('hidden.bs.modal', handleHidden);
      element.removeEventListener('shown.bs.modal', handleShown);
      disposeOverlay(instance, element);
    };
  }, []);

  useEffect(() => {
    if (show) instanceRef.current?.show();
    else instanceRef.current?.hide();
  }, [show]);


  // Render thẳng vào <body>: nếu nằm trong khối position: sticky/fixed/transform (ví dụ thanh quyết định dính
  // của hàng đợi duyệt), hộp thoại bị kẹt dưới lớp nền tối .modal-backdrop của Bootstrap và không bấm được.
  return createPortal(
    <div ref={ref} className="modal fade" tabIndex={-1} aria-labelledby={titleId} aria-hidden="true">
      <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable ${size ? `modal-${size}` : ''}`}>
        <div className="modal-content">
          <div className="modal-header">
            <h2 className="modal-title fs-5" id={titleId}>
              {title}
            </h2>
            <button type="button" className="btn-close" onClick={() => onHide?.()} aria-label={vi.common.close} disabled={busy} />
          </div>
          <div className="modal-body">{show ? children : null}</div>
          {footer && <div className="modal-footer">{footer}</div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
