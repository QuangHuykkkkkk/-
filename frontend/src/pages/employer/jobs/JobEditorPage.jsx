import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getEmployerProfile } from '../../../api/employerApi';
import {
  createEmployerJob,
  getEmployerJob,
  quickUpdateEmployerJob,
  submitEmployerJob,
  updateEmployerJob,
  withdrawJobRevision,
} from '../../../api/employerJobsApi';
import AppModal from '../../../components/common/AppModal';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import PageHeader from '../../../components/common/PageHeader';
import StatusBadge from '../../../components/common/StatusBadge';
import JobPreviewModal from '../../../components/jobs/JobPreviewModal';
import { JOB_CONFIG, SENSITIVE_KEYWORDS } from '../../../config';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import useToast from '../../../hooks/useToast';
import useTooltip from '../../../hooks/useTooltip';
import useUnsavedChanges from '../../../hooks/useUnsavedChanges';
import vi from '../../../i18n/vi';
import { getFieldErrors, isVersionConflict } from '../../../utils/apiErrors';
import { ScrollSpy } from '../../../utils/bootstrap';
import { formatTime } from '../../../utils/format';
import { findSensitiveKeywords } from '../../../utils/jobText';
import { getStatusMeta } from '../../../utils/status';
import JobFormFields from './JobFormFields';
import {
  EDITABLE_STATUSES,
  emptyJob,
  FIELD_LABELS,
  groupOfField,
  JOB_GROUPS,
  previewJob,
  PUBLISHED_STATUSES,
  QUICK_FIELDS,
  toPayload,
  validateJobValues,
  valuesFromJob,
} from './jobForm';
import './JobEditor.css';

const t = vi.jobEditor;
const LIST_PATH = '/ntd/tin';

const snapshot = (values) => JSON.stringify(toPayload(values));
/** Nội dung cần duyệt (bỏ các trường đổi nhanh) — để biết bản đang sửa có khác bản công khai không */
const contentKey = (values) => {
  const payload = toPayload(values);
  QUICK_FIELDS.forEach((field) => delete payload[field]);
  return JSON.stringify(payload);
};

/** Trường không có sự kiện blur rõ ràng → đánh dấu đã chạm ngay khi đổi */
const TOUCH_ON_CHANGE = ['industryId', 'jobTypeIds', 'skills', 'location', 'schedules', 'salaryUnit', 'salaryNegotiable', 'useEmployerAddress'];

/** Cuộn tới một trường và đặt focus vào ô nhập đầu tiên của nó */
const focusField = (field) => {
  const target = document.getElementById(`job-field-${field}`) ?? document.getElementById(`job-${groupOfField(field)}`);
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const focusable = target.matches('input, select, textarea, button, [tabindex]')
    ? target
    : target.querySelector('input:not([disabled]), select:not([disabled]), textarea, button:not([disabled])');
  focusable?.focus({ preventScroll: true });
};

/** Nút Gửi duyệt; khi bị khoá vẫn hiện tooltip giải thích (bọc span vì nút disabled không nhận hover/focus) */
function SubmitButton({ label, disabledReason, busy, onClick, className = '' }) {
  const ref = useTooltip(disabledReason, { enabled: Boolean(disabledReason) });
  return (
    <span ref={ref} className={`d-inline-block ${className}`} tabIndex={disabledReason ? 0 : undefined}>
      <button
        type="button"
        className="btn btn-primary w-100"
        disabled={Boolean(disabledReason) || busy}
        style={disabledReason ? { pointerEvents: 'none' } : undefined}
        onClick={onClick}
      >
        <i className="bi bi-send me-1" aria-hidden="true" />
        {label}
      </button>
    </span>
  );
}

function SaveStatus({ saveState, dirty }) {
  let content = null;
  if (saveState.status === 'saving') {
    content = (
      <>
        <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
        {t.saving}
      </>
    );
  } else if (saveState.status === 'error') {
    content = <span className="text-danger">{t.saveFailed}</span>;
  } else if (dirty) {
    content = t.unsaved;
  } else if (saveState.at) {
    content = (
      <>
        <i className="bi bi-check2 me-1 text-success" aria-hidden="true" />
        {t.savedAt(formatTime(saveState.at))}
      </>
    );
  }
  return (
    <div className="small text-body-secondary job-save-status" aria-live="polite">
      {content}
    </div>
  );
}

function EditorSkeleton() {
  return (
    <div className="row g-4" aria-busy="true">
      <span className="visually-hidden">{vi.common.loading}</span>
      <div className="col-lg-3 d-none d-lg-block placeholder-glow">
        {JOB_GROUPS.map((g) => (
          <span key={g.id} className="placeholder col-10 mb-3 d-block" />
        ))}
      </div>
      <div className="col-lg-9 placeholder-glow">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card mb-3">
            <div className="card-body">
              <span className="placeholder col-4 mb-3 d-block" />
              <span className="placeholder col-12 mb-2 d-block" style={{ height: 38 }} />
              <span className="placeholder col-12 d-block" style={{ height: 38 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Trang tạo / sửa tin tuyển dụng: /ntd/tin/moi và /ntd/tin/:id/sua
 */
export default function JobEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const profileQuery = useFetch(getEmployerProfile, []);
  const profile = profileQuery.data;

  const [job, setJob] = useState(null);
  const [loadState, setLoadState] = useState({ loading: Boolean(id), error: null });
  const [values, setValues] = useState(null);
  const [saved, setSaved] = useState(null);
  const [touched, setTouched] = useState(() => new Set());
  const [showAll, setShowAll] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [saveState, setSaveState] = useState({ status: 'idle', at: null });
  const [conflict, setConflict] = useState(false);
  const [quickSaving, setQuickSaving] = useState(null);
  const [dialog, setDialog] = useState(null); // 'preview' | 'pending' | 'check' | 'submit' | 'withdraw'

  const initedRef = useRef(null); // 'new' hoặc id tin đã nạp vào form
  const savingRef = useRef(null);
  const latest = useRef({});

  // ---------- nạp dữ liệu ----------

  const resetTo = useCallback((data, formValues) => {
    setJob(data);
    setValues(formValues);
    setSaved(snapshot(formValues));
    setTouched(new Set());
    setShowAll(false);
    setServerErrors({});
    setConflict(false);
    setSaveState({ status: 'idle', at: null });
  }, []);

  const loadJob = useCallback(
    async (jobId) => {
      setLoadState({ loading: true, error: null });
      try {
        const data = await getEmployerJob(jobId);
        resetTo(data, valuesFromJob(data));
        setLoadState({ loading: false, error: null });
      } catch (error) {
        setLoadState({ loading: false, error });
      }
    },
    [resetTo],
  );

  useEffect(() => {
    const key = id ?? 'new';
    if (initedRef.current === key) return;
    if (id) {
      initedRef.current = key;
      loadJob(id);
      return;
    }
    if (!profile) return;
    initedRef.current = key;
    resetTo(null, emptyJob(profile));
    setLoadState({ loading: false, error: null });
  }, [id, profile, loadJob, resetTo]);

  // ---------- trạng thái suy ra ----------

  const status = job?.status ?? 'draft';
  const published = PUBLISHED_STATUSES.includes(status);
  const pendingEdit = job?.pendingRevision?.kind === 'edit';
  const editable = Boolean(values) && (!job || (EDITABLE_STATUSES.includes(status) && !pendingEdit));
  const verified = profile?.verificationStatus === 'verified';
  const dirty = Boolean(values) && saved !== null && snapshot(values) !== saved;
  const flaggedSections = status === 'changes_requested' ? job?.lastModeration?.sections ?? [] : [];

  const clientErrors = useMemo(() => (values ? validateJobValues(values, profile) : {}), [values, profile]);
  const allErrors = useMemo(() => ({ ...clientErrors, ...serverErrors }), [clientErrors, serverErrors]);
  const errorList = useMemo(
    () => JOB_GROUPS.flatMap((g) => g.fields).filter((field) => allErrors[field]),
    [allErrors],
  );
  const sensitive = useMemo(() => (values ? findSensitiveKeywords(values, SENSITIVE_KEYWORDS) : []), [values]);

  const hasContentChanges = !published || !job?.live || (values && contentKey(values) !== contentKey(valuesFromJob(job.live)));
  const quickChanged =
    published && job?.live && values ? QUICK_FIELDS.filter((field) => String(values[field] ?? '') !== String(job.live[field] ?? '')) : [];

  const errorOf = (field) => serverErrors[field] || (showAll || touched.has(field) ? clientErrors[field] ?? '' : '');
  const groupValid = (group) => group.fields.every((field) => !allErrors[field]);

  useEffect(() => {
    latest.current = { values, job, dirty, editable, conflict };
  });

  useDocumentTitle(id ? t.editTitle : t.newTitle);
  const leaveDialog = useUnsavedChanges(dirty && editable);

  // ---------- thay đổi form ----------

  const setField = useCallback((field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    if (TOUCH_ON_CHANGE.includes(field)) setTouched((current) => (current.has(field) ? current : new Set(current).add(field)));
  }, []);

  const touch = useCallback((field) => setTouched((current) => (current.has(field) ? current : new Set(current).add(field))), []);

  // ---------- lưu nháp ----------

  const save = useCallback(
    ({ auto = false } = {}) => {
      if (savingRef.current) return savingRef.current;
      const { values: current, job: existing } = latest.current;
      const payload = toPayload(current);
      const sentSnapshot = JSON.stringify(payload);

      const run = (async () => {
        setSaveState((s) => ({ ...s, status: 'saving' }));
        try {
          const data = existing
            ? await updateEmployerJob(existing.id, { ...payload, version: existing.version })
            : await createEmployerJob(payload);
          setJob(data);
          latest.current.job = data;
          setSaved(sentSnapshot);
          setSaveState({ status: 'saved', at: new Date() });
          if (!existing) {
            initedRef.current = String(data.id);
            navigate(`${LIST_PATH}/${data.id}/sua`, { replace: true, state: { skipUnsavedCheck: true } });
            if (!auto) toast.success(t.created);
          }
          return data;
        } catch (err) {
          setSaveState((s) => ({ ...s, status: 'error' }));
          if (isVersionConflict(err)) {
            setConflict(true);
          } else if (err?.status === 422) {
            setServerErrors(getFieldErrors(err));
            setShowAll(true);
            if (!auto) toast.error(t.invalid);
          } else if (err?.code === 'PENDING_REVISION_EXISTS' && existing) {
            toast.error(t.pendingExists);
            loadJob(existing.id);
          } else if (!auto) {
            toast.error(err?.message || t.saveFailed);
          }
          return null;
        } finally {
          savingRef.current = null;
        }
      })();
      savingRef.current = run;
      return run;
    },
    [navigate, toast, loadJob],
  );

  /** Tự lưu: chỉ khi có thay đổi, không xung đột; tin mới cần có tiêu đề trước khi tạo nháp */
  const autosave = useCallback(() => {
    const { dirty: isDirty, editable: canEdit, conflict: hasConflict, job: existing, values: current } = latest.current;
    if (!isDirty || !canEdit || hasConflict) return;
    if (!existing && !current?.title?.trim()) return;
    save({ auto: true });
  }, [save]);

  useEffect(() => {
    if (!editable) return undefined;
    const timer = setInterval(autosave, JOB_CONFIG.autosaveMs);
    return () => clearInterval(timer);
  }, [editable, autosave]);

  // Mục lục: scrollspy + tự lưu khi chuyển sang nhóm khác
  const formReady = Boolean(values);
  useEffect(() => {
    if (!formReady || !document.getElementById('job-toc')) return undefined;
    const spy = new ScrollSpy(document.body, { target: '#job-toc', rootMargin: '0px 0px -55%' });
    const onActivate = () => autosave();
    document.body.addEventListener('activate.bs.scrollspy', onActivate);
    return () => {
      document.body.removeEventListener('activate.bs.scrollspy', onActivate);
      spy.dispose();
    };
  }, [formReady, autosave]);

  const jumpTo = (event, groupId) => {
    event.preventDefault();
    const section = document.getElementById(`job-${groupId}`);
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.getElementById(`job-${groupId}-title`)?.focus({ preventScroll: true });
  };

  // ---------- đổi nhanh (không cần duyệt lại) ----------

  const saveQuick = async (field) => {
    setQuickSaving(field);
    try {
      const value = field === 'headcount' ? Number(values.headcount) : values[field];
      const data = await quickUpdateEmployerJob(job.id, { [field]: value });
      setJob(data);
      // Bản đã lưu cũng nhận giá trị mới → không còn tính là thay đổi chưa lưu
      setSaved((current) => {
        const parsed = JSON.parse(current);
        parsed[field] = toPayload(values)[field];
        return JSON.stringify(parsed);
      });
      toast.success(vi.jobs.fields.quickSaved);
    } catch (err) {
      if (err?.status === 422) setServerErrors((current) => ({ ...current, ...getFieldErrors(err) }));
      else toast.error(err?.message || t.saveFailed);
    } finally {
      setQuickSaving(null);
    }
  };

  // ---------- gửi duyệt ----------

  const startSubmit = () => {
    setShowAll(true);
    if (Object.keys(allErrors).length) {
      setDialog('check');
      return;
    }
    setDialog('submit');
  };

  const doSubmit = async () => {
    let current = job;
    if (!current || dirty) {
      current = await save();
      if (!current) {
        setDialog(null);
        return;
      }
    }
    try {
      await submitEmployerJob(current.id);
      toast.success(published ? t.revisionSubmitted : t.submitted);
      navigate(LIST_PATH, { state: { skipUnsavedCheck: true } });
    } catch (err) {
      if (err?.code === 'EMPLOYER_NOT_VERIFIED') {
        setDialog(null);
        toast.error(t.notVerifiedError);
        profileQuery.reload();
      } else if (err?.code === 'PENDING_REVISION_EXISTS') {
        setDialog(null);
        toast.error(t.pendingExists);
        loadJob(current.id);
      } else if (err?.status === 422) {
        setServerErrors(getFieldErrors(err));
        setDialog('check');
      } else {
        setDialog(null);
        toast.error(err?.message || t.saveFailed);
      }
    }
  };

  const doWithdraw = async () => {
    try {
      const data = await withdrawJobRevision(job.id);
      resetTo(data, valuesFromJob(data));
      setDialog(null);
      toast.success(status === 'pending_review' ? t.withdrawnToDraft : t.revisionWithdrawn);
    } catch (err) {
      setDialog(null);
      toast.error(err?.message || t.saveFailed);
      loadJob(job.id);
    }
  };

  // ---------- render ----------

  const pageTitle = id ? t.editTitle : t.newTitle;
  const header = (
    <PageHeader
      title={pageTitle}
      subtitle={job ? <StatusBadge domain="job" status={job.isExpired ? 'expired' : job.status} audience="employer" size="md" /> : null}
      breadcrumbs={[{ label: vi.jobList.title, to: LIST_PATH }, { label: pageTitle }]}
    />
  );

  if (loadState.error) {
    return (
      <>
        {header}
        <div className="alert alert-danger d-flex flex-wrap align-items-center gap-2" role="alert">
          <span className="me-auto">{loadState.error.status === 404 ? loadState.error.message : t.loadError}</span>
          {loadState.error.status !== 404 && (
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => loadJob(id)}>
              {vi.common.retry}
            </button>
          )}
          <Link to={LIST_PATH} className="btn btn-sm btn-outline-secondary">
            {t.backToList}
          </Link>
        </div>
      </>
    );
  }

  if (loadState.loading || !values || (profileQuery.loading && !profile)) {
    return (
      <>
        {header}
        {profileQuery.error ? (
          <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
            <span className="me-auto">{t.loadError}</span>
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={profileQuery.reload}>
              {vi.common.retry}
            </button>
          </div>
        ) : (
          <EditorSkeleton />
        )}
      </>
    );
  }

  const statusLabel = getStatusMeta('job', status, 'employer').label;
  const employerCard = { name: profile?.displayName, verifiedAt: profile?.verifiedAt ?? null, logoUrl: profile?.logo?.url ?? null };

  let submitDisabledReason = '';
  if (!verified) submitDisabledReason = t.needVerification;
  else if (!hasContentChanges) submitDisabledReason = t.noContentChanges;

  const actions = (vertical) => (
    <div className={vertical ? 'd-grid gap-2' : 'd-flex align-items-center gap-2'}>
      {vertical && <SaveStatus saveState={saveState} dirty={dirty} />}
      <button
        type="button"
        className="btn btn-outline-secondary"
        onClick={() => save()}
        disabled={saveState.status === 'saving' || (!dirty && Boolean(job))}
      >
        <i className="bi bi-floppy me-1" aria-hidden="true" />
        {t.saveDraft}
      </button>
      <button type="button" className="btn btn-outline-primary" onClick={() => setDialog('preview')}>
        <i className="bi bi-eye me-1" aria-hidden="true" />
        {t.preview}
      </button>
      <SubmitButton
        label={published ? t.submitRevision : t.submit}
        disabledReason={submitDisabledReason}
        busy={saveState.status === 'saving'}
        onClick={startSubmit}
        className={vertical ? '' : 'flex-grow-1'}
      />
      {vertical && !verified && (
        <Link to="/ntd/xac-minh" className="small text-center">
          {t.verifyNow}
        </Link>
      )}
    </div>
  );

  const moderation = job?.lastModeration;
  const reasonBlock = moderation && (
    <>
      {moderation.reason && (
        <p className="mb-1">
          <strong>{t.reason}:</strong> {moderation.reason}
        </p>
      )}
      {moderation.sections?.length > 0 && (
        <p className="mb-0">
          <strong>{t.sectionsToFix}:</strong>{' '}
          {moderation.sections.map((s) => JOB_GROUPS.find((g) => g.id === s)?.label ?? s).join(', ')}
        </p>
      )}
    </>
  );

  return (
    <div className={`job-editor ${editable ? 'has-mobile-bar' : ''}`}>
      {header}

      {conflict && (
        <div className="alert alert-danger d-flex flex-wrap align-items-center gap-2" role="alert">
          <span className="me-auto">{t.conflict}</span>
          <button type="button" className="btn btn-sm btn-danger" onClick={() => loadJob(job.id)}>
            {t.reload}
          </button>
        </div>
      )}

      {status === 'changes_requested' && (
        <div className="alert alert-warning" role="status">
          <h2 className="h6 fw-bold">{t.changesRequestedTitle}</h2>
          {reasonBlock}
        </div>
      )}
      {status === 'rejected' && (
        <div className="alert alert-danger" role="status">
          <h2 className="h6 fw-bold">{t.rejectedTitle}</h2>
          {reasonBlock}
        </div>
      )}
      {status === 'pending_review' && (
        <div className="alert alert-info d-flex flex-wrap align-items-center gap-2" role="status">
          <span className="me-auto">{t.pendingReviewNotice}</span>
          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setDialog('withdraw')}>
            {t.withdrawToDraft}
          </button>
        </div>
      )}
      {published && !pendingEdit && (
        <div className="alert alert-info" role="status">
          <i className="bi bi-info-circle me-2" aria-hidden="true" />
          {t.publishedNotice}
        </div>
      )}
      {pendingEdit && (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2" role="status">
          <span className="me-auto">
            <i className="bi bi-hourglass-split me-2" aria-hidden="true" />
            {t.pendingRevisionNotice}
          </span>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setDialog('pending')}>
            {t.viewPending}
          </button>
          <button type="button" className="btn btn-sm btn-warning" onClick={() => setDialog('withdraw')}>
            {t.withdrawAndEdit}
          </button>
        </div>
      )}
      {['closed', 'hidden'].includes(status) && (
        <div className="alert alert-secondary d-flex flex-wrap align-items-center gap-2" role="status">
          <div className="me-auto">
            {t.notEditable(statusLabel)}
            {status === 'hidden' && moderation?.reason && (
              <div className="small mt-1">
                <strong>{t.reason}:</strong> {moderation.reason}
              </div>
            )}
          </div>
          <Link to={LIST_PATH} className="btn btn-sm btn-outline-secondary">
            {t.backToList}
          </Link>
        </div>
      )}

      <div className="row g-4">
        <aside className="col-lg-3 d-none d-lg-block">
          <div className="job-editor-aside">
            <nav id="job-toc" aria-label={t.toc}>
              <div className="small fw-bold text-uppercase text-body-secondary mb-2">{t.toc}</div>
              <ul className="nav flex-column job-toc">
                {JOB_GROUPS.map((group) => {
                  const valid = groupValid(group);
                  return (
                    <li key={group.id} className="nav-item">
                      <a className="nav-link d-flex align-items-center gap-2" href={`#job-${group.id}`} onClick={(e) => jumpTo(e, group.id)}>
                        <i
                          className={`bi ${valid ? 'bi-check-circle-fill text-success' : 'bi-circle text-body-tertiary'}`}
                          aria-hidden="true"
                        />
                        <span className="flex-grow-1">{group.label}</span>
                        <span className="visually-hidden">({valid ? t.groupValid : t.groupInvalid})</span>
                        {flaggedSections.includes(group.id) && (
                          <span className="badge rounded-pill badge-soft badge-soft-warning">{t.needsFix}</span>
                        )}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>
            {editable && (
              <div className="mt-4" role="group" aria-label={t.actionsLabel}>
                {actions(true)}
              </div>
            )}
          </div>
        </aside>

        <div className="col-lg-9">
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (editable) startSubmit();
            }}
          >
            <fieldset disabled={!editable} className="job-editor-fieldset">
              <JobFormFields
                values={values}
                setField={setField}
                errorOf={errorOf}
                touch={touch}
                profile={profile}
                flaggedSections={flaggedSections}
                published={published && !pendingEdit}
                quick={{ changed: quickChanged, saving: quickSaving, onSave: saveQuick }}
              />
            </fieldset>
          </form>
        </div>
      </div>

      {editable && (
        <div className="job-editor-mobilebar d-lg-none" role="group" aria-label={t.actionsLabel}>
          <SaveStatus saveState={saveState} dirty={dirty} />
          {actions(false)}
          {!verified && (
            <Link to="/ntd/xac-minh" className="small d-block mt-1">
              {t.needVerification} · {t.verifyNow}
            </Link>
          )}
        </div>
      )}

      <JobPreviewModal
        show={dialog === 'preview'}
        title={t.previewTitle}
        job={dialog === 'preview' ? { ...previewJob(values, profile), status } : null}
        employer={employerCard}
        onHide={() => setDialog(null)}
      />
      <JobPreviewModal
        show={dialog === 'pending'}
        title={t.pendingRevisionPreview}
        job={dialog === 'pending' ? job?.pendingRevision?.data ?? null : null}
        employer={employerCard}
        onHide={() => setDialog(null)}
      />

      <AppModal
        show={dialog === 'check'}
        title={t.checkTitle}
        onHide={() => setDialog(null)}
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setDialog(null)}>
            {vi.common.close}
          </button>
        }
      >
        <p>{t.checkErrors(errorList.length)}</p>
        <div className="list-group mb-3">
          {errorList.map((field) => (
            <button
              key={field}
              type="button"
              className="list-group-item list-group-item-action d-flex gap-2"
              onClick={() => {
                setDialog(null);
                setTimeout(() => focusField(field), 350);
              }}
            >
              <i className="bi bi-exclamation-circle text-danger mt-1" aria-hidden="true" />
              <span>
                <strong>{FIELD_LABELS[field]}</strong>
                <span className="d-block small text-body-secondary">{allErrors[field]}</span>
              </span>
            </button>
          ))}
        </div>
        {sensitive.length > 0 && (
          <div className="alert alert-warning small mb-0">
            <strong className="d-block">{t.sensitiveTitle}</strong>
            {t.sensitiveText(sensitive.join(', '))}
          </div>
        )}
      </AppModal>

      <ConfirmDialog
        show={dialog === 'submit'}
        title={published ? t.confirmRevisionTitle : t.confirmSubmitTitle}
        description={
          <>
            <p className="mb-2">{published ? t.confirmRevisionText : t.confirmSubmitText}</p>
            {sensitive.length > 0 && (
              <div className="alert alert-warning small mb-0">
                <strong className="d-block">{t.sensitiveTitle}</strong>
                {t.sensitiveText(sensitive.join(', '))}
              </div>
            )}
          </>
        }
        confirmLabel={published ? t.submitRevision : t.submit}
        onConfirm={doSubmit}
        onCancel={() => setDialog(null)}
      />

      <ConfirmDialog
        show={dialog === 'withdraw'}
        title={status === 'pending_review' ? t.withdrawDraftTitle : t.withdrawRevisionTitle}
        description={status === 'pending_review' ? t.withdrawDraftText : t.withdrawRevisionText}
        confirmLabel={status === 'pending_review' ? t.withdrawToDraft : t.withdrawAndEdit}
        onConfirm={doWithdraw}
        onCancel={() => setDialog(null)}
      />

      {leaveDialog}
    </div>
  );
}
