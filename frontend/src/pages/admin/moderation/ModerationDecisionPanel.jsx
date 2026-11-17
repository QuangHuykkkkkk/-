import { useEffect, useId, useRef, useState } from 'react';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import StatusBadge from '../../../components/common/StatusBadge';
import vi from '../../../i18n/vi';
import { JOB_GROUPS } from '../../employer/jobs/jobForm';
import { availableActions, REASON_ACTIONS } from './moderationConfig';

const t = vi.moderation;

const BUTTONS = {
  approve: { className: 'btn-success', icon: 'bi-check2-circle' },
  request_changes: { className: 'btn-warning', icon: 'bi-exclamation-triangle' },
  reject: { className: 'btn-outline-danger', icon: 'bi-x-circle' },
  hide: { className: 'btn-outline-danger', icon: 'bi-eye-slash' },
  unhide: { className: 'btn-success', icon: 'bi-eye' },
};

/**
 * Thanh quyết định kiểm duyệt tin.
 * Yêu cầu chỉnh sửa / Từ chối / Ẩn tin: lý do bắt buộc (+ mẫu chọn nhanh); Yêu cầu chỉnh sửa chọn thêm các mục cần sửa.
 * Mọi quyết định đi qua ConfirmDialog.
 *
 * @param {object} props
 * @param {object} props.detail
 * @param {(decision: { action: string, reason?: string, sections?: string[] }) => void} props.onDecide
 * @param {number} props.approveSignal  Tăng giá trị để mở hộp xác nhận phê duyệt (phím tắt A)
 */
export default function ModerationDecisionPanel({ detail, onDecide, approveSignal }) {
  const formId = useId();
  const [mode, setMode] = useState(null);
  const [reason, setReason] = useState('');
  const [sections, setSections] = useState([]);
  const [reasonError, setReasonError] = useState('');
  const [confirm, setConfirm] = useState(null);

  // Mở form lý do → cuộn form vào vùng nhìn thấy (thanh quyết định có thể đang cuộn bên trong) và đặt focus ô lý do
  const formRef = useRef(null);
  useEffect(() => {
    if (!mode) return;
    formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    document.getElementById(`${formId}-reason`)?.focus({ preventScroll: true });
  }, [mode, formId]);
  const actions = availableActions(detail);
  const title = (detail.revision?.data ?? detail.job).title || vi.jobs.detail.untitled;

  useEffect(() => {
    setMode(null);
    setReason('');
    setSections([]);
    setReasonError('');
    setConfirm(null);
  }, [detail.id]);

  const handledSignal = useRef(approveSignal);
  useEffect(() => {
    if (approveSignal === handledSignal.current) return;
    handledSignal.current = approveSignal;
    if (actions.includes('approve')) setConfirm('approve');
  }, [approveSignal, actions]);

  if (!actions.length) {
    return (
      <section className="card">
        <div className="card-body">
          <h2 className="h6 fw-bold">{t.decisionTitle}</h2>
          <StatusBadge domain="job" status={detail.status} audience="admin" size="md" />
          <p className="small text-body-secondary mt-3 mb-0">{t.readonlyChanges}</p>
        </div>
      </section>
    );
  }

  const choose = (action) => {
    if (REASON_ACTIONS.includes(action)) {
      setMode((current) => (current === action ? null : action));
      setReasonError('');
    } else {
      setConfirm(action);
    }
  };

  const submitForm = (event) => {
    event.preventDefault();
    if (!reason.trim()) {
      setReasonError(vi.validation.reasonRequired);
      document.getElementById(`${formId}-reason`)?.focus();
      return;
    }
    setConfirm(mode);
  };

  const decide = () => {
    const action = confirm;
    setConfirm(null);
    setMode(null);
    onDecide(
      REASON_ACTIONS.includes(action)
        ? { action, reason: reason.trim(), sections: action === 'request_changes' ? sections : [] }
        : { action },
    );
  };

  const toggleSection = (id) => setSections((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  let confirmText = '';
  if (confirm === 'approve') confirmText = detail.revision?.kind === 'edit' ? t.confirmText.approveRevision : t.confirmText.approve;
  else if (confirm === 'unhide') confirmText = t.confirmText.unhide;
  else if (confirm) confirmText = t.confirmText.withReason(reason.trim());

  return (
    <section className="card">
      <div className="card-body">
        <h2 className="h6 fw-bold">{t.decisionTitle}</h2>
        <div className="d-grid gap-2">
          {actions.map((action) => (
            <button
              key={action}
              type="button"
              className={`btn ${BUTTONS[action].className}`}
              aria-expanded={REASON_ACTIONS.includes(action) ? mode === action : undefined}
              onClick={() => choose(action)}
            >
              <i className={`bi ${BUTTONS[action].icon} me-1`} aria-hidden="true" />
              {t.actions[action]}
            </button>
          ))}
        </div>

        {mode && (
          <form ref={formRef} className="mt-3 border-top pt-3" onSubmit={submitForm} noValidate>
            <h3 className="h6">{t.actions[mode]}</h3>
            <div className="mb-2 d-flex flex-wrap gap-1" role="group" aria-label={vi.confirm.reasonPresets}>
              {t.reasonPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`btn btn-sm ${reason === preset ? 'btn-secondary' : 'btn-outline-secondary'}`}
                  aria-pressed={reason === preset}
                  onClick={() => {
                    setReason(preset);
                    setReasonError('');
                  }}
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="mb-2">
              <label htmlFor={`${formId}-reason`} className="form-label small fw-medium">
                {t.reasonLabel} <span className="text-danger" aria-hidden="true">*</span>
              </label>
              <textarea
                id={`${formId}-reason`}
                className={`form-control form-control-sm ${reasonError ? 'is-invalid' : ''}`}
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setReasonError('');
                }}
                aria-invalid={reasonError ? true : undefined}
                aria-describedby={reasonError ? `${formId}-reason-error` : undefined}
              />
              {reasonError && (
                <div id={`${formId}-reason-error`} className="invalid-feedback" role="alert">
                  {reasonError}
                </div>
              )}
            </div>
            {mode === 'request_changes' && (
              <fieldset className="mb-3">
                <legend className="form-label small fw-medium fs-6">{t.sectionsLabel}</legend>
                {JOB_GROUPS.map((group) => (
                  <div className="form-check" key={group.id}>
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id={`${formId}-section-${group.id}`}
                      checked={sections.includes(group.id)}
                      onChange={() => toggleSection(group.id)}
                    />
                    <label className="form-check-label small" htmlFor={`${formId}-section-${group.id}`}>
                      {group.label}
                    </label>
                  </div>
                ))}
              </fieldset>
            )}
            <div className="d-flex gap-2">
              <button type="submit" className={`btn btn-sm ${mode === 'request_changes' ? 'btn-warning' : 'btn-danger'}`}>
                {t.send}
              </button>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setMode(null)}>
                {t.cancel}
              </button>
            </div>
          </form>
        )}

        <p className="small text-body-secondary mt-3 mb-0">
          <i className="bi bi-keyboard me-1" aria-hidden="true" />
          {t.shortcuts}
        </p>
      </div>

      <ConfirmDialog
        show={Boolean(confirm)}
        tone={confirm === 'approve' || confirm === 'unhide' ? 'default' : 'danger'}
        title={confirm ? t.confirmTitle[confirm](title) : ''}
        description={confirmText}
        confirmLabel={confirm ? t.actions[confirm] : ''}
        onConfirm={decide}
        onCancel={() => setConfirm(null)}
      />
    </section>
  );
}
