import { useEffect, useId, useState } from 'react';
import vi from '../../i18n/vi';
import AppModal from '../common/AppModal';

const t = vi.withdraw;
const REASONS = ['found_other_job', 'schedule_changed', 'not_suitable', 'other'];

/**
 * Hộp thoại rút đơn (tone danger): lý do tuỳ chọn (radio mẫu) + ghi chú. Chống bấm hai lần khi đang gửi.
 * @param {object} props
 * @param {boolean} props.show
 * @param {(payload: { reason: string|null, note: string }) => Promise<void>} props.onConfirm
 * @param {() => void} props.onCancel
 */
export default function WithdrawDialog({ show, onConfirm, onCancel }) {
  const baseId = useId();
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!show) return;
    setReason(null);
    setNote('');
    setBusy(false);
  }, [show]);

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirm({ reason, note: note.trim() });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppModal
      show={show}
      title={t.title}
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
        {t.text}
      </p>
      <fieldset className="mb-3">
        <legend className="form-label fs-6 fw-medium">{t.reasonLegend}</legend>
        {REASONS.map((key) => (
          <div className="form-check" key={key}>
            <input
              className="form-check-input"
              type="radio"
              name={`${baseId}-reason`}
              id={`${baseId}-${key}`}
              checked={reason === key}
              onChange={() => setReason(key)}
            />
            <label className="form-check-label" htmlFor={`${baseId}-${key}`}>
              {t.reasons[key]}
            </label>
          </div>
        ))}
      </fieldset>
      <label htmlFor={`${baseId}-note`} className="form-label fw-medium">
        {t.note}
      </label>
      <textarea id={`${baseId}-note`} className="form-control" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
    </AppModal>
  );
}
