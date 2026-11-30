import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getPublicCatalog } from '../../api/catalogApi';
import { createReport, getReportConfig } from '../../api/reportsApi';
import useAuth from '../../hooks/useAuth';
import useFetch from '../../hooks/useFetch';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { getFieldErrors } from '../../utils/apiErrors';
import { formatDateTime } from '../../utils/format';
import { newIdempotencyKey } from '../../utils/studentProfile';
import AppModal from '../common/AppModal';
import EvidenceUploader from './EvidenceUploader';
import './Reports.css';

const t = vi.reports;
const MY_REPORTS = { student: '/sinh-vien/bao-cao', employer: '/ntd/bao-cao' };

/** Phần nội dung form; được tạo mới mỗi lần mở hộp thoại */
function ReportForm({ formId, target, busy, setBusy, onUploading, onSent, onNavigate }) {
  const baseId = useId();
  const { user } = useAuth();
  const toast = useToast();
  const setup = useFetch(() => Promise.all([getPublicCatalog('report-reasons'), getReportConfig()]), []);
  const [reasonId, setReasonId] = useState(null);
  const [description, setDescription] = useState('');
  const [evidence, setEvidence] = useState({ ids: [], uploading: false });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null); // { text, reports?: bool }
  const keyRef = useRef(newIdempotencyKey());
  const busyRef = useRef(false);

  useEffect(() => onUploading(evidence.uploading), [evidence.uploading, onUploading]);

  if (setup.error) {
    return (
      <div className="alert alert-danger d-flex flex-wrap align-items-center gap-2 mb-0" role="alert">
        <span className="me-auto">{t.reasonsError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={setup.reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  }
  if (!setup.data) {
    return (
      <div className="placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className="placeholder w-100 rounded d-block mb-2" style={{ height: 44 }} />
        ))}
      </div>
    );
  }

  const [reasons, config] = setup.data;
  const reason = reasons.find((r) => r.id === reasonId);

  const submit = async (event) => {
    event.preventDefault();
    if (busyRef.current || evidence.uploading) return;
    const next = {};
    if (!reasonId) next.reasonId = t.reasonRequired;
    if (description.trim().length < config.descriptionMin) next.description = t.descriptionMin(config.descriptionMin);
    setErrors(next);
    setNotice(null);
    if (next.reasonId) {
      document.getElementById(`${baseId}-reason-${reasons[0]?.id}`)?.focus();
      return;
    }
    if (next.description) {
      document.getElementById(`${baseId}-description`)?.focus();
      return;
    }

    busyRef.current = true;
    setBusy(true);
    try {
      await createReport(
        {
          targetType: target.type,
          ...(target.type === 'job_post' ? { jobPostId: target.id } : { employerId: target.id }),
          reasonId,
          description: description.trim(),
          evidenceFileIds: evidence.ids,
        },
        keyRef.current,
      );
      toast.success(t.sent);
      onSent();
    } catch (err) {
      if (err?.code === 'REPORT_ALREADY_OPEN') setNotice({ text: t.alreadyOpen, reports: true });
      else if (err?.code === 'DAILY_LIMIT') setNotice({ text: t.dailyLimit(err.data.limit, formatDateTime(err.data.retryAt)) });
      else if (err?.status === 422) {
        setErrors(getFieldErrors(err));
        setNotice({ text: err.message });
      } else setNotice({ text: err?.message || vi.errors.generic });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <form id={formId} onSubmit={submit} noValidate className="d-grid gap-3">
      <div className="bg-body-tertiary rounded p-3">
        <span className="text-body-secondary">{t.target[target.type]}: </span>
        <strong>{target.title}</strong>
        {target.type === 'job_post' && target.employerName && <> – {target.employerName}</>}
      </div>

      <fieldset disabled={busy}>
        <legend className="fs-6 fw-semibold">
          {t.reasonLegend} <span className="text-danger-emphasis" aria-hidden="true">*</span>
        </legend>
        <div className="d-grid gap-2">
          {reasons.map((r) => (
            <label key={r.id} className="reason-option" htmlFor={`${baseId}-reason-${r.id}`}>
              <input
                id={`${baseId}-reason-${r.id}`}
                className="form-check-input"
                type="radio"
                name={`${baseId}-reason`}
                checked={reasonId === r.id}
                onChange={() => {
                  setReasonId(r.id);
                  setErrors((e) => ({ ...e, reasonId: undefined }));
                }}
                aria-describedby={errors.reasonId ? `${baseId}-reason-error` : undefined}
              />
              <span className="flex-grow-1">{r.name}</span>
              {r.severity === 3 && (
                <span className="text-danger-emphasis" title={t.severe}>
                  <i className="bi bi-exclamation-triangle-fill" aria-hidden="true" />
                  <span className="visually-hidden"> {t.severe}</span>
                </span>
              )}
            </label>
          ))}
        </div>
        {errors.reasonId && (
          <div id={`${baseId}-reason-error`} className="invalid-feedback d-block" role="alert">
            {errors.reasonId}
          </div>
        )}
      </fieldset>

      {reason?.severity === 3 && (
        <div className="alert alert-danger d-flex gap-2 mb-0" role="alert">
          <i className="bi bi-exclamation-octagon-fill" aria-hidden="true" />
          <span>{config.urgentNotice}</span>
        </div>
      )}

      <div>
        <label htmlFor={`${baseId}-description`} className="form-label fw-semibold">
          {t.description} <span className="text-danger-emphasis" aria-hidden="true">*</span>
        </label>
        <textarea
          id={`${baseId}-description`}
          className={`form-control ${errors.description ? 'is-invalid' : ''}`}
          rows={5}
          maxLength={config.descriptionMax}
          value={description}
          required
          disabled={busy}
          onChange={(e) => {
            setDescription(e.target.value);
            setErrors((x) => ({ ...x, description: undefined }));
          }}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={`${errors.description ? `${baseId}-description-error ` : ''}${baseId}-description-hint`}
        />
        {errors.description && (
          <div id={`${baseId}-description-error`} className="invalid-feedback" role="alert">
            {errors.description}
          </div>
        )}
        <div id={`${baseId}-description-hint`} className="form-text d-flex justify-content-between gap-3">
          <span>{t.descriptionHint}</span>
          <span className="num">
            {description.trim().length}/{config.descriptionMax}
          </span>
        </div>
      </div>

      <EvidenceUploader config={config} onChange={setEvidence} error={errors.evidenceFileIds} disabled={busy} />

      <p className="mb-0 small">
        <i className="bi bi-incognito me-1" aria-hidden="true" />
        {t.anonymous}
      </p>

      {notice && (
        <div className="alert alert-warning mb-0" role="alert">
          {notice.text}
          {notice.reports && (
            <>
              {'. '}
              <button type="button" className="btn btn-link p-0 align-baseline" onClick={() => onNavigate(MY_REPORTS[user?.role])}>
                {t.viewReport}
              </button>
            </>
          )}
        </div>
      )}
    </form>
  );
}

/**
 * Hộp thoại "Báo cáo vi phạm" (toàn màn hình trên điện thoại).
 * @param {{ target: object|null, show: boolean, session: number, onClose: () => void }} props
 */
export default function ReportModal({ target, show, session, onClose }) {
  const formId = useId();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  return (
    <AppModal
      show={show}
      title={t.title}
      size="lg modal-fullscreen-sm-down"
      onHide={onClose}
      busy={busy}
      footer={
        <>
          {uploading && <span className="small text-body-secondary me-auto">{t.evidenceUploading}</span>}
          <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={busy}>
            {vi.common.cancel}
          </button>
          <button type="submit" form={formId} className="btn btn-danger" disabled={busy || uploading}>
            {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
            {t.submit}
          </button>
        </>
      }
    >
      {target && (
        <ReportForm
          key={session}
          formId={formId}
          target={target}
          busy={busy}
          setBusy={setBusy}
          onUploading={setUploading}
          onSent={onClose}
          onNavigate={(path) => {
            onClose();
            navigate(path);
          }}
        />
      )}
    </AppModal>
  );
}
