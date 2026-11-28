import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import vi from '../../i18n/vi';
import { disposeOverlay, Offcanvas } from '../../utils/bootstrap';

/**
 * Offcanvas điều khiển bằng prop `open` (Bootstrap 5), render vào <body> để không bị kẹt trong khối sticky.
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose        Gọi khi người dùng đóng (nút ×, Esc, bấm nền)
 * @param {React.ReactNode} props.title
 * @param {'end'|'bottom'|'start'} [props.placement='end']
 * @param {string} [props.className]
 * @param {React.ReactNode} [props.footer]  Thanh nút dính dưới
 * @param {boolean} [props.busy=false]      Đang gửi: chặn đóng
 */
export default function OffcanvasPanel({ open, onClose, title, placement = 'end', className = '', footer, busy = false, children }) {
  const ref = useRef(null);
  const instanceRef = useRef(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  const openRef = useRef(open);
  closeRef.current = onClose;
  busyRef.current = busy;
  openRef.current = open;

  useEffect(() => {
    const element = ref.current;
    const instance = Offcanvas.getOrCreateInstance(element);
    instanceRef.current = instance;
    const onHide = (event) => {
      if (busyRef.current && openRef.current) event.preventDefault();
    };
    const onHidden = () => {
      if (openRef.current) closeRef.current?.();
    };
    element.addEventListener('hide.bs.offcanvas', onHide);
    element.addEventListener('hidden.bs.offcanvas', onHidden);
    return () => {
      element.removeEventListener('hide.bs.offcanvas', onHide);
      element.removeEventListener('hidden.bs.offcanvas', onHidden);
      // Phần tử còn trong DOM (StrictMode chạy thử cleanup rồi mount lại): giữ instance, nếu dispose trễ
      // khi đang mở thì ref sẽ trỏ vào instance đã huỷ và lần hide() sau bị lỗi.
      if (element.isConnected) return;
      disposeOverlay(instance, element);
    };
  }, []);

  useEffect(() => {
    if (open) instanceRef.current?.show();
    else instanceRef.current?.hide();
  }, [open]);

  return createPortal(
    <div ref={ref} className={`offcanvas offcanvas-${placement} ${className}`} tabIndex={-1} aria-labelledby={titleId}>
      <div className="offcanvas-header border-bottom">
        <h2 id={titleId} className="offcanvas-title h5 mb-0">
          {title}
        </h2>
        <button type="button" className="btn-close" aria-label={vi.common.close} onClick={() => onClose?.()} disabled={busy} />
      </div>
      <div className="offcanvas-body">{children}</div>
      {footer && <div className="border-top p-3 d-flex flex-wrap gap-2">{footer}</div>}
    </div>,
    document.body,
  );
}
