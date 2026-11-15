import { useEffect, useId, useRef } from 'react';
import vi from '../../i18n/vi';
import { disposeOverlay, Modal } from '../../utils/bootstrap';

/**
 * Hộp thoại chứa form (Bootstrap Modal): tiêu đề, nội dung, nút Huỷ + nút gửi.
 * Đóng bằng Esc / nút Huỷ / nền → onClose. Đang gửi (busy) thì không đóng được.
 *
 * @param {object} props
 * @param {boolean} props.show
 * @param {string} props.title
 * @param {React.ReactNode} props.children
 * @param {string} props.submitLabel
 * @param {(event: Event) => void} props.onSubmit
 * @param {() => void} props.onClose
 * @param {boolean} [props.busy]
 * @param {boolean} [props.disabled]      Vô hiệu nút gửi
 * @param {'primary'|'danger'|'success'} [props.tone='primary']
 * @param {'sm'|'lg'} [props.size]
 */
export default function FormDialog({ show, title, children, submitLabel, onSubmit, onClose, busy = false, disabled = false, tone = 'primary', size }) {
  const ref = useRef(null);
  const instanceRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  const showRef = useRef(show);
  onCloseRef.current = onClose;
  busyRef.current = busy;
  showRef.current = show;
  const titleId = useId();

  useEffect(() => {
    const element = ref.current;
    const instance = Modal.getOrCreateInstance(element, { backdrop: true, keyboard: true });
    instanceRef.current = instance;
    const onHide = (event) => {
      if (busyRef.current && showRef.current) event.preventDefault();
    };
    const onHidden = () => {
      if (showRef.current) onCloseRef.current?.();
    };
    element.addEventListener('hide.bs.modal', onHide);
    element.addEventListener('hidden.bs.modal', onHidden);
    return () => {
      element.removeEventListener('hide.bs.modal', onHide);
      element.removeEventListener('hidden.bs.modal', onHidden);
      disposeOverlay(instance, element);
    };
  }, []);

  useEffect(() => {
    if (show) instanceRef.current?.show();
    else instanceRef.current?.hide();
  }, [show]);

  return (
    <div ref={ref} className="modal fade" tabIndex={-1} aria-labelledby={titleId} aria-hidden="true">
      <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable ${size ? `modal-${size}` : ''}`}>
        <form
          className="modal-content"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(event);
          }}
        >
          <div className="modal-header">
            <h2 className="modal-title fs-5" id={titleId}>
              {title}
            </h2>
            <button type="button" className="btn-close" data-bs-dismiss="modal" aria-label={vi.common.close} disabled={busy} />
          </div>
          <div className="modal-body">{show && children}</div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline-secondary" data-bs-dismiss="modal" disabled={busy}>
              {vi.common.cancel}
            </button>
            <button type="submit" className={`btn btn-${tone}`} disabled={busy || disabled} aria-busy={busy}>
              {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
