import { useEffect, useId, useRef, useState } from 'react';
import { getLockImpact, lockUser } from '../../api/adminUsersApi';
import useFetch from '../../hooks/useFetch';
import vi from '../../i18n/vi';
import { getFieldErrors } from '../../utils/apiErrors';
import { newIdempotencyKey } from '../../utils/studentProfile';
import AppModal from '../common/AppModal';
import LoadError from '../common/LoadError';
import SkeletonBlocks from '../common/SkeletonBlocks';

const t = vi.lockAccount;
const IMPACT_ICONS = {
  hiddenJobs: 'bi-eye-slash',
  activeApplications: 'bi-file-earmark-check',
  upcomingInterviews: 'bi-calendar-x',
  openOffers: 'bi-envelope-x',
};

function ImpactStep({ impact }) {
  const employer = impact.role === 'employer';
  const texts = employer ? t.employerImpact : t.studentImpact;
  const rows = Object.keys(IMPACT_ICONS).filter((key) => texts[key]);
  return (
    <>
      <h3 className="h6 fw-bold">{t.impactTitle}</h3>
      <ul className="list-group mb-3">
        <li className="list-group-item d-flex gap-2">
          <i className="bi bi-box-arrow-right text-danger-emphasis" aria-hidden="true" />
          {employer ? t.employerLogin : t.studentImpact.login}
        </li>
        {rows.map((key) => (
          <li key={key} className="list-group-item d-flex gap-2">
            <i className={`bi ${IMPACT_ICONS[key]} ${impact[key] > 0 ? 'text-danger-emphasis' : 'text-body-secondary'}`} aria-hidden="true" />
            {texts[key](impact[key])}
          </li>
        ))}
      </ul>
      {impact.notes.map((note) => (
        <p key={note} className={`small mb-1 ${note === impact.fixedNote ? 'fw-semibold' : 'text-body-secondary'}`}>
          <i className="bi bi-info-circle me-1" aria-hidden="true" />
          {note}
        </p>
      ))}
    </>
  );
}

function ReasonStep({ formId, impact, reportId, values, onChange, errors, onSubmit, busy }) {
  const baseId = useId();
  const presets = [...impact.lockReasons, ...(reportId ? [t.byReport(reportId)] : [])];
  const set = (key) => (e) => onChange(key, e.target.value);
  const describedBy = (key, hint) =>
    [errors[key] && `${baseId}-${key}-error`, hint && `${baseId}-${key}-hint`].filter(Boolean).join(' ') || undefined;
  const errorNode = (key) =>
    errors[key] && (
      <div id={`${baseId}-${key}-error`} className="invalid-feedback" role="alert">
        {errors[key]}
      </div>
    );

  return (
    <form id={formId} onSubmit={onSubmit} noValidate>
      <fieldset disabled={busy} className="d-grid gap-3">
        <div>
          <label htmlFor={`${baseId}-reason`} className="form-label fw-semibold">
            {t.reason} <span className="text-danger-emphasis" aria-hidden="true">*</span>
          </label>
          <div className="d-flex flex-wrap gap-1 mb-2" role="group" aria-label={t.reasonTemplates}>
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`btn btn-sm ${values.reason === preset ? 'btn-secondary' : 'btn-outline-secondary'}`}
                aria-pressed={values.reason === preset}
                onClick={() => onChange('reason', preset)}
              >
                {preset}
              </button>
            ))}
          </div>
          <textarea
            id={`${baseId}-reason`}
            className={`form-control ${errors.reason ? 'is-invalid' : ''}`}
            rows={2}
            maxLength={impact.lockLimits.reason}
            value={values.reason}
            onChange={set('reason')}
            aria-describedby={describedBy('reason')}
          />
          {errorNode('reason')}
        </div>

        {impact.reports.length > 0 && !reportId && (
          <div>
            <label htmlFor={`${baseId}-report`} className="form-label fw-semibold">
              {t.report}
            </label>
            <select id={`${baseId}-report`} className="form-select" value={values.reportId} onChange={set('reportId')}>
              <option value="">{t.noReport}</option>
              {impact.reports.map((r) => (
                <option key={r.id} value={r.id}>
                  {t.reportOption(r)}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor={`${baseId}-publicMessage`} className="form-label fw-semibold">
            {t.publicMessage}
          </label>
          <textarea
            id={`${baseId}-publicMessage`}
            className={`form-control ${errors.publicMessage ? 'is-invalid' : ''}`}
            rows={2}
            maxLength={impact.lockLimits.publicMessage}
            placeholder={values.reason}
            value={values.publicMessage}
            onChange={set('publicMessage')}
            aria-describedby={describedBy('publicMessage', true)}
          />
          {errorNode('publicMessage')}
          <div id={`${baseId}-publicMessage-hint`} className="form-text">
            {t.publicMessageHint}
          </div>
        </div>

        <div>
          <label htmlFor={`${baseId}-confirmEmail`} className="form-label fw-semibold">
            {t.confirmEmail(impact.email)}
          </label>
          <input
            id={`${baseId}-confirmEmail`}
            type="email"
            className={`form-control ${errors.confirmEmail ? 'is-invalid' : ''}`}
            autoComplete="off"
            value={values.confirmEmail}
            onChange={set('confirmEmail')}
            aria-describedby={describedBy('confirmEmail')}
          />
          {errorNode('confirmEmail')}
        </div>
      </fieldset>
    </form>
  );
}

const EMPTY = { reason: '', publicMessage: '', reportId: '', confirmEmail: '' };

/**
 * Khoá tài khoản 2 bước: xem ảnh hưởng → lý do + nhập lại email.
 * @param {object} props
 * @param {boolean} props.show
 * @param {number|null} props.userId
 * @param {number} [props.reportId]   Khoá theo báo cáo này (ẩn ô chọn báo cáo)
 * @param {(lock: { reason, publicMessage, confirmEmail }) => Promise<any>} [props.onSubmit]  Mặc định gọi API khoá
 * @param {(result: object) => void} props.onLocked
 * @param {() => void} props.onClose
 */
export default function LockAccountModal({ show, userId, reportId, onSubmit, onLocked, onClose }) {
  const formId = useId();
  const [step, setStep] = useState(1);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const keyRef = useRef('');
  const impact = useFetch(() => (show && userId ? getLockImpact(userId) : Promise.resolve(null)), [show, userId]);

  useEffect(() => {
    if (!show) return;
    setStep(1);
    // Khoá theo báo cáo: người bị khoá không thấy mã báo cáo nội bộ
    setValues(reportId ? { ...EMPTY, reason: t.byReport(reportId), publicMessage: t.defaultPublicMessage } : EMPTY);
    setErrors({});
    setFormError('');
    keyRef.current = newIdempotencyKey();
  }, [show, reportId]);

  const change = (key, value) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setFormError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busyRef.current) return;
    const next = {};
    if (!values.reason.trim()) next.reason = t.reasonRequired;
    if (values.confirmEmail.trim().toLowerCase() !== impact.data.email.toLowerCase()) next.confirmEmail = t.emailMismatch;
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length) return;

    busyRef.current = true;
    setBusy(true);
    try {
      const lock = { reason: values.reason.trim(), publicMessage: values.publicMessage.trim(), confirmEmail: values.confirmEmail.trim() };
      const result = onSubmit
        ? await onSubmit(lock, keyRef.current)
        : await lockUser(userId, { ...lock, ...(values.reportId && { reportId: Number(values.reportId) }) }, keyRef.current);
      onLocked(result);
    } catch (err) {
      setErrors(getFieldErrors(err));
      setFormError(err?.message || vi.errors.generic);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const ready = impact.data && !impact.loading && !impact.error;
  return (
    <AppModal
      show={show}
      size="lg modal-fullscreen-sm-down"
      title={ready ? t.title(impact.data.name) : t.submit}
      onHide={onClose}
      busy={busy}
      footer={
        <>
          <span className="small text-body-secondary me-auto">{t.step(step)}</span>
          {step === 1 ? (
            <>
              <button type="button" className="btn btn-outline-secondary" onClick={onClose}>
                {vi.common.cancel}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setStep(2)} disabled={!ready}>
                {t.next}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setStep(1)} disabled={busy}>
                {t.back}
              </button>
              <button type="submit" form={formId} className="btn btn-danger" disabled={busy}>
                {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
                {t.submit}
              </button>
            </>
          )}
        </>
      }
    >
      {impact.error && <LoadError message={impact.error.message || t.loadError} onRetry={impact.reload} className="mb-0" />}
      {!impact.error && !ready && <SkeletonBlocks heights={[160, 40]} />}
      {ready && step === 1 && <ImpactStep impact={impact.data} />}
      {ready && step === 2 && (
        <>
          <ReasonStep
            formId={formId}
            impact={impact.data}
            reportId={reportId}
            values={values}
            onChange={change}
            errors={errors}
            onSubmit={submit}
            busy={busy}
          />
          {formError && !Object.values(errors).some(Boolean) && <LoadError message={formError} className="mt-3 mb-0" />}
        </>
      )}
    </AppModal>
  );
}
