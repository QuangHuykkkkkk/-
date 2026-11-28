import { useEffect, useId, useState } from 'react';
import AppModal from '../../../components/common/AppModal';
import vi from '../../../i18n/vi';

const t = vi.rejectDialog;
const REASONS = ['schedule_mismatch', 'missing_skills', 'position_filled', 'other'];

/**
 * Từ chối ứng viên (một hoặc nhiều đơn): lý do bắt buộc (mẫu chọn nhanh + ô ghi rõ),
 * checkbox chia sẻ lý do với ứng viên (mặc định tắt). Chống bấm hai lần khi đang gửi.
 * @param {object} props
 * @param {boolean} props.show
 * @param {string} [props.name]   Tên ứng viên (một đơn)
 * @param {number} [props.count]  Số đơn (từ chối hàng loạt)
 * @param {(payload: { reasonCode: string, reason: string, shareReasonWithStudent: boolean }) => Promise<void>} props.onConfirm
 * @param {() => void} props.onCancel
 */
export default function RejectDialog({ show, name, count, onConfirm, onCancel }) {
  const baseId = useId();
  const bulk = typeof count === 'number';
  const [code, setCode] = useState(null);
  const [note, setNote] = useState('');
  const [share, setShare] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!show) return;
    setCode(null);
    setNote('');
    setShare(false);
    setErrors({});
    setBusy(false);
  }, [show]);

  const confirm = async () => {
    if (busy) return;
    const next = {};
    if (!code && !note.trim()) next.reason = t.reasonRequired;
    if (code === 'other' && !note.trim()) next.note = t.noteRequired;
    setErrors(next);
    if (Object.keys(next).length) {
      document.getElementById(next.note ? `${baseId}-note` : `${baseId}-${REASONS[0]}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      await onConfirm({ reasonCode: code ?? 'other', reason: note.trim(), shareReasonWithStudent: share });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppModal
      show={show}
      title={bulk ? t.titleBulk(count) : t.title(name ?? '')}
      onHide={onCancel}
      busy={busy}
      footer={
        <>
          <button type="button" className="btn btn-outline-secondary" onClick={onCancel} disabled={busy}>
            {vi.common.cancel}
          </button>
          <button type="button" className="btn btn-danger" onClick={confirm} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
            {t.confirm}
          </button>
        </>
      }
    >
      <p>
        <i className="bi bi-exclamation-triangle-fill text-danger me-2" aria-hidden="true" />
        {bulk ? t.textBulk(count) : t.text}
      </p>
      <fieldset className="mb-3" aria-describedby={errors.reason ? `${baseId}-reason-error` : undefined}>
        <legend className="form-label fs-6 fw-medium">
          {t.reasonLegend} <span className="text-danger" aria-hidden="true">*</span>
        </legend>
        {REASONS.map((key) => (
          <div className="form-check" key={key}>
            <input
              className={`form-check-input ${errors.reason ? 'is-invalid' : ''}`}
              type="radio"
              name={`${baseId}-reason`}
              id={`${baseId}-${key}`}
              checked={code === key}
              onChange={() => {
                setCode(key);
                setErrors({});
              }}
            />
            <label className="form-check-label" htmlFor={`${baseId}-${key}`}>
              {t.reasons[key]}
            </label>
          </div>
        ))}
        {errors.reason && (
          <div id={`${baseId}-reason-error`} className="invalid-feedback d-block" role="alert">
            {errors.reason}
          </div>
        )}
      </fieldset>
      <label htmlFor={`${baseId}-note`} className="form-label fw-medium">
        {t.note}
        {code === 'other' && <span className="text-danger" aria-hidden="true"> *</span>}
      </label>
      <textarea
        id={`${baseId}-note`}
        className={`form-control ${errors.note ? 'is-invalid' : ''}`}
        rows={2}
        maxLength={500}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          setErrors({});
        }}
        aria-invalid={errors.note ? true : undefined}
        aria-describedby={errors.note ? `${baseId}-note-error` : undefined}
      />
      {errors.note && (
        <div id={`${baseId}-note-error`} className="invalid-feedback" role="alert">
          {errors.note}
        </div>
      )}
      <div className="form-check mt-3">
        <input className="form-check-input" type="checkbox" id={`${baseId}-share`} checked={share} onChange={(e) => setShare(e.target.checked)} />
        <label className="form-check-label" htmlFor={`${baseId}-share`}>
          {bulk ? t.shareBulk : t.share}
        </label>
        <div className="form-text">{t.shareHint}</div>
      </div>
    </AppModal>
  );
}
