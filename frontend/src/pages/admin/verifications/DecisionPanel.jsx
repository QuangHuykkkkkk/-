import { useEffect, useId, useRef, useState } from 'react';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import StatusBadge from '../../../components/common/StatusBadge';
import vi from '../../../i18n/vi';
import { formatDateTime } from '../../../utils/format';
import { flagOptions } from './verificationConfig';

const t = vi.adminVerification;

/**
 * Thanh quyết định: Phê duyệt / Yêu cầu bổ sung / Từ chối.
 * Yêu cầu bổ sung & Từ chối mở form (lý do bắt buộc + mẫu chọn nhanh, hướng dẫn khắc phục, trường cần sửa).
 * Mọi quyết định đi qua ConfirmDialog.
 *
 * @param {object} props
 * @param {object} props.detail
 * @param {(decision: { action, reason?, fixGuidance?, flaggedFields? }) => void} props.onDecide
 * @param {number} props.approveSignal  Tăng giá trị để mở hộp xác nhận phê duyệt (phím tắt A)
 */
export default function DecisionPanel({ detail, onDecide, approveSignal }) {
  const formId = useId();
  const [mode, setMode] = useState(null); // null | 'needs_more_info' | 'reject'
  const [reason, setReason] = useState('');
  const [fixGuidance, setFixGuidance] = useState('');
  const [flagged, setFlagged] = useState([]);
  const [reasonError, setReasonError] = useState('');
  const [confirm, setConfirm] = useState(null); // { action }

  // Mở form lý do → cuộn form vào vùng nhìn thấy (thanh quyết định có thể đang cuộn bên trong) và đặt focus ô lý do
  const formRef = useRef(null);
  useEffect(() => {
    if (!mode) return;
    formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    document.getElementById(`${formId}-reason`)?.focus({ preventScroll: true });
  }, [mode, formId]);

  // Đổi hồ sơ → xoá form
  useEffect(() => {
    setMode(null);
    setReason('');
    setFixGuidance('');
    setFlagged([]);
    setReasonError('');
    setConfirm(null);
  }, [detail.id]);

  // Chỉ phản ứng với lần bấm phím A mới (không mở lại khi chuyển hồ sơ)
  const handledSignal = useRef(approveSignal);
  useEffect(() => {
    if (approveSignal === handledSignal.current) return;
    handledSignal.current = approveSignal;
    if (detail.status === 'pending') setConfirm({ action: 'approve' });
  }, [approveSignal, detail.status]);

  if (detail.status !== 'pending') {
    return (
      <section className="card">
        <div className="card-body">
          <h2 className="h6 fw-bold">{t.decisionTitle}</h2>
          <StatusBadge domain="verification" status={detail.status} audience="admin" size="md" />
          {detail.decidedAt && <div className="small text-body-secondary mt-2">{formatDateTime(detail.decidedAt)}</div>}
          {detail.decisionReason && (
            <p className="small mt-2 mb-0">
              <span className="text-body-secondary">{t.decisionReason}:</span> {detail.decisionReason}
            </p>
          )}
          <p className="small text-body-secondary mt-3 mb-0">{t.readonly}</p>
        </div>
      </section>
    );
  }

  const openForm = (nextMode) => {
    setMode((current) => (current === nextMode ? null : nextMode));
    setReasonError('');
  };

  const submitForm = (event) => {
    event.preventDefault();
    if (!reason.trim()) {
      setReasonError(vi.validation.reasonRequired);
      document.getElementById(`${formId}-reason`)?.focus();
      return;
    }
    setConfirm({ action: mode });
  };

  const decide = () => {
    const action = confirm.action;
    setConfirm(null);
    onDecide(
      action === 'approve'
        ? { action }
        : { action, reason: reason.trim(), fixGuidance: fixGuidance.trim(), flaggedFields: flagged },
    );
  };

  const toggleFlag = (key) => setFlagged((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));

  const confirmTitle =
    confirm?.action === 'approve'
      ? t.confirmApproveTitle(detail.employerName)
      : confirm?.action === 'reject'
        ? t.confirmRejectTitle(detail.employerName)
        : t.confirmNeedsTitle(detail.employerName);

  return (
    <section className="card">
      <div className="card-body">
        <h2 className="h6 fw-bold">{t.decisionTitle}</h2>
        <div className="d-grid gap-2">
          <button type="button" className="btn btn-success" onClick={() => setConfirm({ action: 'approve' })}>
            <i className="bi bi-check2-circle me-1" aria-hidden="true" />
            {t.approve}
          </button>
          <button type="button" className="btn btn-warning" aria-expanded={mode === 'needs_more_info'} onClick={() => openForm('needs_more_info')}>
            <i className="bi bi-exclamation-triangle me-1" aria-hidden="true" />
            {t.needsMoreInfo}
          </button>
          <button type="button" className="btn btn-outline-danger" aria-expanded={mode === 'reject'} onClick={() => openForm('reject')}>
            <i className="bi bi-x-circle me-1" aria-hidden="true" />
            {t.reject}
          </button>
        </div>

        {mode && (
          <form ref={formRef} className="mt-3 border-top pt-3" onSubmit={submitForm} noValidate>
            <h3 className="h6">{mode === 'reject' ? t.reject : t.needsMoreInfo}</h3>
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
                rows={2}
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
            <div className="mb-2">
              <label htmlFor={`${formId}-guide`} className="form-label small fw-medium">
                {t.fixGuidanceLabel}
              </label>
              <textarea
                id={`${formId}-guide`}
                className="form-control form-control-sm"
                rows={2}
                value={fixGuidance}
                placeholder={t.fixGuidancePlaceholder}
                onChange={(e) => setFixGuidance(e.target.value)}
              />
            </div>
            <fieldset className="mb-3">
              <legend className="form-label small fw-medium fs-6">{t.flagLabel}</legend>
              {flagOptions(detail).map((option) => (
                <div className="form-check" key={option.key}>
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id={`${formId}-flag-${option.key}`}
                    checked={flagged.includes(option.key)}
                    onChange={() => toggleFlag(option.key)}
                  />
                  <label className="form-check-label small" htmlFor={`${formId}-flag-${option.key}`}>
                    {option.label}
                  </label>
                </div>
              ))}
            </fieldset>
            <div className="d-flex gap-2">
              <button type="submit" className={`btn btn-sm ${mode === 'reject' ? 'btn-danger' : 'btn-warning'}`}>
                {t.sendDecision}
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
        tone={confirm?.action === 'approve' ? 'default' : 'danger'}
        title={confirmTitle}
        description={confirm?.action === 'approve' ? t.confirmApproveText : t.confirmDecisionText(reason.trim())}
        confirmLabel={confirm?.action === 'approve' ? t.approve : confirm?.action === 'reject' ? t.reject : t.needsMoreInfo}
        onConfirm={decide}
        onCancel={() => setConfirm(null)}
      />
    </section>
  );
}
