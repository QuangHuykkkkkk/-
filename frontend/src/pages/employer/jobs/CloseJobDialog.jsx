import { useEffect, useId, useState } from 'react';
import AppModal from '../../../components/common/AppModal';
import vi from '../../../i18n/vi';

const t = vi.jobList.closeDialog;
const REASONS = ['filled', 'no_need', 'other'];

/**
 * Hộp thoại đóng tin: chọn lý do (Đã tuyển đủ / Không còn nhu cầu / Khác + ghi chú).
 * @param {object} props
 * @param {{ title: string }|null} props.job   null = đóng hộp thoại
 * @param {(reason: string) => Promise<void>} props.onConfirm
 * @param {() => void} props.onCancel
 */
export default function CloseJobDialog({ job, onConfirm, onCancel }) {
  const baseId = useId();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!job) return;
    setReason('');
    setNote('');
    setErrors({});
    setBusy(false);
  }, [job]);

  const submit = async () => {
    const next = {};
    if (!reason) next.reason = t.reasonRequired;
    if (reason === 'other' && !note.trim()) next.note = t.noteRequired;
    setErrors(next);
    if (Object.keys(next).length) return;
    const text = [t.reasons[reason], note.trim()].filter(Boolean).join(': ');
    setBusy(true);
    try {
      await onConfirm(text);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppModal
      show={Boolean(job)}
      title={job ? t.title(job.title) : ''}
      onHide={onCancel}
      busy={busy}
      footer={
        <>
          <button type="button" className="btn btn-outline-secondary" onClick={onCancel} disabled={busy}>
            {vi.common.cancel}
          </button>
          <button type="button" className="btn btn-danger" onClick={submit} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
            {t.confirm}
          </button>
        </>
      }
    >
      <p>{t.text}</p>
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
              checked={reason === key}
              onChange={() => {
                setReason(key);
                setErrors((e) => ({ ...e, reason: undefined }));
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
        {reason === 'other' && <span className="text-danger" aria-hidden="true"> *</span>}
      </label>
      <textarea
        id={`${baseId}-note`}
        className={`form-control ${errors.note ? 'is-invalid' : ''}`}
        rows={2}
        maxLength={300}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          setErrors((x) => ({ ...x, note: undefined }));
        }}
        aria-invalid={errors.note ? true : undefined}
        aria-describedby={errors.note ? `${baseId}-note-error` : undefined}
      />
      {errors.note && (
        <div id={`${baseId}-note-error`} className="invalid-feedback" role="alert">
          {errors.note}
        </div>
      )}
    </AppModal>
  );
}
