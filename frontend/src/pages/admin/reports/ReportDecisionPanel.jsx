import { useId, useRef, useState } from 'react';
import { addReportNote, assignReport } from '../../../api/reportsApi';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import StatusBadge from '../../../components/common/StatusBadge';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatDateTime } from '../../../utils/format';

const t = vi.adminReports;

/** Thêm ghi chú nội bộ (nhiều lần) */
function NoteForm({ reportId, maxLength, onUpdated }) {
  const id = useId();
  const toast = useToast();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (busy || !note.trim()) return;
    setBusy(true);
    try {
      onUpdated(await addReportNote(reportId, note.trim()));
      setNote('');
      toast.success(t.noteAdded);
    } catch (err) {
      toast.error(err?.message || vi.errors.generic);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mb-3 pb-3 border-bottom">
      <label htmlFor={id} className="form-label small fw-semibold">
        {t.noteLabel}
      </label>
      <textarea
        id={id}
        className="form-control form-control-sm"
        rows={2}
        maxLength={maxLength}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        aria-describedby={`${id}-hint`}
      />
      <div id={`${id}-hint`} className="form-text">
        {t.noteHint}
      </div>
      <button type="submit" className="btn btn-sm btn-outline-secondary mt-2" disabled={busy || !note.trim()}>
        {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
        {t.addNote}
      </button>
    </form>
  );
}

/** Form kết luận; tạo mới theo từng báo cáo */
function ResolveForm({ detail, grouped, onResolve, onLock }) {
  const id = useId();
  const { resolutions, noteTemplates, limits, related } = detail;
  const eligible = related.filter((r) => r.canResolveTogether).map((r) => r.id);
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const [together, setTogether] = useState(grouped && eligible.length > 0);
  const [errors, setErrors] = useState({});
  const [confirming, setConfirming] = useState(false);
  const option = resolutions.find((r) => r.value === value);
  const locking = value === 'account_locked' && option && !option.alreadyApplied;
  const count = eligible.length + 1;

  const submit = (event) => {
    event.preventDefault();
    const next = {};
    if (!option) next.resolution = t.resolutionRequired;
    if (option?.needsMessage && !message.trim()) next.message = t.messageRequired;
    if (!note.trim()) next.note = t.noteRequired;
    setErrors(next);
    if (Object.keys(next).length) {
      const target = next.resolution ? `${id}-${resolutions[0]?.value}` : `${id}-${next.message ? 'message' : 'note'}`;
      document.getElementById(target)?.focus();
      return;
    }
    if (locking) onLock(payload());
    else setConfirming(true);
  };

  const payload = () => ({
    resolution: value,
    note: note.trim(),
    ...(option.needsMessage && { warningMessage: message.trim() }),
    applyToRelatedIds: together ? eligible : [],
  });

  const textArea = (key, label, text, setText, maxLength, hint) => (
    <div>
      <label htmlFor={`${id}-${key}`} className="form-label small fw-semibold">
        {label} <span className="text-danger-emphasis" aria-hidden="true">*</span>
      </label>
      {key === 'note' && (
        <div className="d-flex flex-wrap gap-1 mb-2" role="group" aria-label={t.noteTemplates}>
          {noteTemplates.map((template) => (
            <button
              key={template}
              type="button"
              className={`btn btn-sm text-start ${note === template ? 'btn-secondary' : 'btn-outline-secondary'}`}
              aria-pressed={note === template}
              onClick={() => setNote(template)}
            >
              {template}
            </button>
          ))}
        </div>
      )}
      <textarea
        id={`${id}-${key}`}
        className={`form-control form-control-sm ${errors[key] ? 'is-invalid' : ''}`}
        rows={3}
        maxLength={maxLength}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setErrors((x) => ({ ...x, [key]: undefined }));
        }}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={[errors[key] && `${id}-${key}-error`, hint && `${id}-${key}-hint`].filter(Boolean).join(' ') || undefined}
      />
      {errors[key] && (
        <div id={`${id}-${key}-error`} className="invalid-feedback" role="alert">
          {errors[key]}
        </div>
      )}
      {hint && (
        <div id={`${id}-${key}-hint`} className="form-text">
          {hint}
        </div>
      )}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="d-grid gap-3">
      <fieldset>
        <legend className="small fw-semibold mb-2">{t.resolutionLegend}</legend>
        {resolutions.map((r) => (
          <div className="form-check mb-1" key={r.value}>
            <input
              id={`${id}-${r.value}`}
              className="form-check-input"
              type="radio"
              name={`${id}-resolution`}
              checked={value === r.value}
              onChange={() => {
                setValue(r.value);
                setErrors({});
              }}
              aria-describedby={value === r.value ? `${id}-consequence` : undefined}
            />
            <label className={`form-check-label ${r.value === 'account_locked' ? 'text-danger-emphasis' : ''}`} htmlFor={`${id}-${r.value}`}>
              {r.label}
            </label>
            {value === r.value && (
              <div id={`${id}-consequence`} className="small text-body-secondary">
                {r.consequence}
              </div>
            )}
          </div>
        ))}
        {errors.resolution && (
          <div className="invalid-feedback d-block" role="alert">
            {errors.resolution}
          </div>
        )}
      </fieldset>

      {option?.needsMessage && textArea('message', t.message, message, setMessage, limits.message, t.messageHint)}
      {textArea('note', t.resolutionNote, note, setNote, limits.note)}

      {eligible.length > 0 && (
        <div className="form-check">
          <input id={`${id}-together`} className="form-check-input" type="checkbox" checked={together} onChange={(e) => setTogether(e.target.checked)} />
          <label className="form-check-label small" htmlFor={`${id}-together`}>
            {t.applyToGroup(count)}
          </label>
        </div>
      )}

      <button type="submit" className={`btn ${locking || value === 'job_hidden' ? 'btn-danger' : 'btn-primary'}`}>
        {locking ? t.continueLock : t.resolve}
      </button>

      <ConfirmDialog
        show={confirming}
        tone={['job_hidden', 'request_changes'].includes(value) ? 'danger' : 'default'}
        title={option ? t.confirmTitle(option.label) : ''}
        description={
          <>
            {option?.consequence}
            {together && <span className="d-block mt-2 fw-semibold">{t.confirmGroup(count)}</span>}
          </>
        }
        confirmLabel={t.resolve}
        onConfirm={() => {
          setConfirming(false);
          onResolve(payload(), option.label);
        }}
        onCancel={() => setConfirming(false)}
      />
    </form>
  );
}

/**
 * Thanh xử lý báo cáo. Chỉ hiện thao tác có trong allowedActions.
 * @param {object} props
 * @param {object} props.detail
 * @param {boolean} props.grouped                 Đang gom theo đối tượng → mặc định áp dụng cho cả nhóm
 * @param {(detail: object) => void} props.onUpdated
 * @param {() => void} props.onReload             Trạng thái vừa đổi ở nơi khác
 * @param {(payload: object, label: string) => void} props.onResolve
 * @param {(payload: object) => void} props.onLock  Mở bước khoá tài khoản
 */
export default function ReportDecisionPanel({ detail, grouped, onUpdated, onReload, onResolve, onLock }) {
  const toast = useToast();
  const [assigning, setAssigning] = useState(false);
  const busyRef = useRef(false);
  const { report, allowedActions } = detail;

  const assign = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setAssigning(true);
    try {
      onUpdated(await assignReport(report.id));
      toast.success(t.assigned);
    } catch (err) {
      toast.error(err?.code === 'ALREADY_ASSIGNED' ? t.assignedTo(err.data.assignedTo.name) : err?.message || vi.errors.generic);
      if (err?.status === 409) onReload();
    } finally {
      busyRef.current = false;
      setAssigning(false);
    }
  };

  return (
    <section className="card">
      <div className="card-body">
        <h2 className="h6 fw-bold">{t.decision}</h2>

        {allowedActions.includes('assign') && (
          <>
            <button type="button" className="btn btn-primary w-100" onClick={assign} disabled={assigning}>
              {assigning && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
              {t.assign}
            </button>
            <p className="small text-body-secondary mt-2 mb-0">{t.assignHint}</p>
          </>
        )}

        {allowedActions.length === 0 && report.status === 'reviewing' && (
          <div className="alert alert-info mb-0" role="status">
            <div className="fw-semibold">{t.assignedTo(report.assignedTo?.name)}</div>
            <div className="small">{t.viewOnly}</div>
          </div>
        )}

        {report.status === 'resolved' && (
          <>
            <StatusBadge domain="report" status="resolved" audience="admin" size="md" />
            <p className="fw-semibold mt-2 mb-1">{t.resolutions[report.resolution] ?? vi.status.report.resolved}</p>
            <p className="small text-body-secondary mb-2">
              {[report.assignedTo?.name, formatDateTime(report.resolvedAt)].filter(Boolean).join(' · ')}
            </p>
            {report.resolutionNote && <p className="small report-description">{report.resolutionNote}</p>}
            <p className="small mb-0">
              <span className="text-body-secondary">{t.publicOutcome}: </span>
              {report.publicOutcome}
            </p>
          </>
        )}

        {allowedActions.includes('note') && (
          <NoteForm key={`note-${report.id}`} reportId={report.id} maxLength={detail.limits.note} onUpdated={onUpdated} />
        )}
        {allowedActions.includes('resolve') && (
          <ResolveForm key={`resolve-${report.id}`} detail={detail} grouped={grouped} onResolve={onResolve} onLock={onLock} />
        )}
      </div>
    </section>
  );
}
