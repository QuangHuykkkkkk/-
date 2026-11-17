import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import vi from '../../i18n/vi';
import { disposeOverlay, Modal } from '../../utils/bootstrap';

/**
 * Hộp thoại xác nhận (Bootstrap Modal).
 * Esc / bấm nền để huỷ; Bootstrap giữ focus trong modal.
 *
 * @param {object} props
 * @param {boolean} props.show
 * @param {string} props.title
 * @param {React.ReactNode} props.description  Nêu rõ hệ quả cụ thể
 * @param {string} [props.confirmLabel='Xác nhận']
 * @param {'default'|'danger'} [props.tone='default']
 * @param {boolean} [props.requireReason=false]  Bắt buộc nhập lý do trước khi xác nhận
 * @param {string[]} [props.reasonPresets=[]]   Lý do chọn nhanh
 * @param {(reason?: string) => (void|Promise<void>)} props.onConfirm  Trả Promise để hiện spinner
 * @param {() => void} props.onCancel
 */
export default function ConfirmDialog({
  show,
  title,
  description,
  confirmLabel = vi.common.confirm,
  tone = 'default',
  requireReason = false,
  reasonPresets = [],
  onConfirm,
  onCancel,
}) {
  const ref = useRef(null);
  const instanceRef = useRef(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const showRef = useRef(show);
  const onCancelRef = useRef(onCancel);
  const titleId = useId();
  const reasonId = useId();

  showRef.current = show;
  onCancelRef.current = onCancel;

  // Tạo instance một lần, dispose khi unmount
  useEffect(() => {
    const element = ref.current;
    const instance = Modal.getOrCreateInstance(element, { backdrop: true, keyboard: true });
    instanceRef.current = instance;

    const handleHide = (event) => {
      // Đang xử lý: không cho người dùng tự đóng (component cha vẫn đóng được qua show=false)
      if (busyRef.current && showRef.current) event.preventDefault();
    };
    const handleHidden = () => {
      if (showRef.current) onCancelRef.current?.(); // Người dùng tự đóng (Esc, bấm nền)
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
    if (show) {
      setReason('');
      instanceRef.current?.show();
    } else {
      instanceRef.current?.hide();
    }
  }, [show]);

  const trimmedReason = reason.trim();
  const canConfirm = !busy && (!requireReason || trimmedReason.length > 0);

  const handleConfirm = async () => {
    if (!canConfirm) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await onConfirm?.(requireReason ? trimmedReason : undefined);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };


  // Render thẳng vào <body>: nếu nằm trong khối position: sticky/fixed/transform (ví dụ thanh quyết định dính
  // của hàng đợi duyệt), hộp thoại bị kẹt dưới lớp nền tối .modal-backdrop của Bootstrap và không bấm được.
  return createPortal(
    <div ref={ref} className="modal fade" tabIndex={-1} aria-labelledby={titleId} aria-hidden="true">
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content">
          <div className="modal-header">
            <h2 className="modal-title fs-5" id={titleId}>
              {tone === 'danger' && <i className="bi bi-exclamation-triangle-fill text-danger me-2" aria-hidden="true" />}
              {title}
            </h2>
            <button type="button" className="btn-close" onClick={() => onCancel?.()} aria-label={vi.common.close} disabled={busy} />
          </div>
          <div className="modal-body">
            <div className="text-body-secondary">{description}</div>

            {requireReason && (
              <div className="mt-3">
                {reasonPresets.length > 0 && (
                  <div className="mb-2" role="group" aria-label={vi.confirm.reasonPresets}>
                    <div className="small text-body-secondary mb-1">{vi.confirm.reasonPresets}</div>
                    <div className="d-flex flex-wrap gap-2">
                      {reasonPresets.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className={`btn btn-sm ${reason === preset ? 'btn-secondary' : 'btn-outline-secondary'}`}
                          aria-pressed={reason === preset}
                          onClick={() => setReason(preset)}
                          disabled={busy}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <label htmlFor={reasonId} className="form-label fw-semibold">
                  {vi.confirm.reasonLabel} <span className="text-danger">*</span>
                </label>
                <textarea
                  id={reasonId}
                  className="form-control"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={vi.confirm.reasonPlaceholder}
                  disabled={busy}
                  required
                />
              </div>
            )}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline-secondary" onClick={() => onCancel?.()} disabled={busy}>
              {vi.common.cancel}
            </button>
            <button
              type="button"
              className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
              onClick={handleConfirm}
              disabled={!canConfirm}
              aria-busy={busy}
            >
              {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
