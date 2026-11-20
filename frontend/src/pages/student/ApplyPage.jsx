import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getApplyPreview, submitApplication } from '../../api/applicationsApi';
import { getSimilarJobs } from '../../api/publicApi';
import { updatePrivacy } from '../../api/studentApi';
import AppModal from '../../components/common/AppModal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import WeekGrid from '../../components/common/WeekGrid';
import ConnectedJobCard from '../../components/jobs/ConnectedJobCard';
import MatchScore from '../../components/student/MatchScore';
import PrivacyOptions from '../../components/student/PrivacyOptions';
import QuickProfileModal from '../../components/student/QuickProfileModal';
import useCvUpload from '../../components/student/useCvUpload';
import useCvViewer from '../../components/student/useCvViewer';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useStudent from '../../hooks/useStudent';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { fromApiSlots } from '../../utils/availability';
import { formatDate, formatSalary } from '../../utils/format';
import { insertAtCursor, newIdempotencyKey, sessionGet, sessionSet } from '../../utils/studentProfile';
import { Avatar } from './profile/BasicCard';
import './Student.css';

const t = vi.apply;

const parseId = (slugId = '') => {
  const id = Number(String(slugId).split('-').pop());
  return Number.isInteger(id) && id > 0 ? id : null;
};

const salaryText = (job) => (job.salaryNegotiable ? vi.job.negotiable : formatSalary(job.salaryMin, job.salaryMax, job.salaryUnit));

function JobSummary({ job }) {
  return (
    <div>
      <div className="small text-body-secondary mb-1">{t.summaryTitle}</div>
      <div className="fw-semibold">{job.title}</div>
      <div className="small d-flex flex-wrap align-items-center gap-1 mb-2">
        <span>{job.employer?.name}</span>
        <VerifiedBadge verifiedAt={job.employer?.verifiedAt ?? null} />
      </div>
      <ul className="list-unstyled small mb-0 d-grid gap-1">
        <li>
          <i className="bi bi-cash-coin me-2 text-body-secondary" aria-hidden="true" />
          <span className="fw-semibold text-success-emphasis">{salaryText(job)}</span>
        </li>
        {job.areaText && (
          <li>
            <i className="bi bi-geo-alt me-2 text-body-secondary" aria-hidden="true" />
            {job.areaText}
          </li>
        )}
        {job.deadline && (
          <li>
            <i className="bi bi-hourglass-split me-2 text-body-secondary" aria-hidden="true" />
            {t.deadline(formatDate(job.deadline))}
          </li>
        )}
      </ul>
    </div>
  );
}

function Block({ title, children, extra }) {
  const id = useId();
  return (
    <section className="card mb-3" aria-labelledby={id}>
      <div className="card-body">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
          <h2 id={id} className="h6 fw-bold mb-0 me-auto">
            {title}
          </h2>
          {extra}
        </div>
        {children}
      </div>
    </section>
  );
}

/** Xác nhận ứng tuyển: /viec-lam/:slugId/ung-tuyen (trang riêng để nút Back hoạt động tự nhiên) */
export default function ApplyPage() {
  const { slugId } = useParams();
  const jobId = parseId(slugId);
  const navigate = useNavigate();
  const toast = useToast();
  const baseId = useId();
  const messageRef = useRef(null);
  const { refreshOverview } = useStudent();
  const preview = useFetch(() => (jobId ? getApplyPreview(jobId) : Promise.reject({ status: 404 })), [jobId]);
  const data = preview.data;
  const draftKey = `apply-message-${jobId}`;

  const [idempotencyKey] = useState(newIdempotencyKey);
  const [cvChoice, setCvChoice] = useState(null); // id CV | 'none'
  const [message, setMessage] = useState(() => sessionGet(draftKey) ?? '');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [networkError, setNetworkError] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [closed, setClosed] = useState(false);
  const autoQuickShown = useRef(false);
  const similar = useFetch(() => (closed ? getSimilarJobs(jobId, 3) : Promise.resolve([])), [closed, jobId]);
  const { open: viewCv, viewer } = useCvViewer();
  const maxMessage = data?.coverMessageMax ?? 500;

  useDocumentTitle(data?.job ? t.title(data.job.title) : undefined);

  // Chọn sẵn CV mặc định (lần đầu có dữ liệu)
  useEffect(() => {
    if (data?.cvs && cvChoice === null) setCvChoice(data.defaultCvId ?? (data.cvs[0]?.id ?? 'none'));
  }, [data, cvChoice]);

  // Hồ sơ thiếu trường tối thiểu → mở Hồ sơ nhanh trước (một lần)
  useEffect(() => {
    if (data?.missingRequired?.length && !autoQuickShown.current) {
      autoQuickShown.current = true;
      setQuickOpen(true);
    }
  }, [data]);

  // Quay lại tab sau khi sửa hồ sơ ở tab khác → tải lại phần xem trước (giữ CV đã chọn, lời nhắn)
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !submitting) preview.reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [preview, submitting]);

  const changeMessage = (value) => {
    const next = value.slice(0, maxMessage);
    setMessage(next);
    sessionSet(draftKey, next);
  };

  const upload = useCvUpload({
    onUploaded: (_profile, cv) => {
      preview.reload();
      if (cv) setCvChoice(cv.id);
      toast.success(vi.studentProfile.cv.added);
    },
    onError: (msg) => toast.error(msg),
  });

  const submit = async () => {
    setSubmitting(true);
    setNetworkError(false);
    try {
      const result = await submitApplication(
        { jobId, cvId: cvChoice === 'none' ? null : cvChoice, coverMessage: message.trim() },
        idempotencyKey,
      );
      sessionSet(draftKey, null);
      setConfirmOpen(false);
      refreshOverview();
      navigate(`/sinh-vien/don-ung-tuyen/${result.applicationId}?moi=1`, { replace: true });
    } catch (err) {
      setConfirmOpen(false);
      if (err?.code === 'ALREADY_APPLIED') {
        toast.info(t.alreadyApplied);
        navigate(`/sinh-vien/don-ung-tuyen/${err.data?.applicationId}`, { replace: true });
      } else if (err?.status === 410) {
        setClosed(true);
      } else if (err?.code === 'PROFILE_INCOMPLETE') {
        toast.error(t.profileIncomplete);
        setQuickOpen(true);
      } else if (err?.status === 0) {
        setNetworkError(true);
      } else {
        toast.error(err?.message || vi.student.saveFailed);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const changePrivacy = async (value) => {
    try {
      await updatePrivacy(value);
      preview.setData((d) => ({ ...d, contactSharePolicy: value }));
      toast.success(vi.studentProfile.privacy.updated);
      setPrivacyOpen(false);
    } catch (err) {
      toast.error(err?.message || vi.student.saveFailed);
    }
  };

  const jobPath = data?.job ? `/viec-lam/${data.job.slug}-${data.job.id}` : '/viec-lam';
  const topbar = (
    <div className="d-flex align-items-center gap-2 mb-3">
      <Link to={jobPath} className="btn btn-sm btn-outline-secondary flex-shrink-0">
        <i className="bi bi-arrow-left me-1" aria-hidden="true" />
        {t.back}
      </Link>
      <h1 className="h5 fw-bold mb-0 text-truncate">{data?.job ? t.title(data.job.title) : vi.common.loading}</h1>
    </div>
  );

  // ---------- trạng thái tải / lỗi ----------
  if (preview.error && !data) {
    return (
      <>
        {topbar}
        <div className="alert alert-danger d-flex flex-wrap align-items-center gap-2" role="alert">
          <span className="me-auto">{preview.error.status === 404 ? vi.publicJob.goneReason.missing : t.loadError}</span>
          {preview.error.status !== 404 && (
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={preview.reload}>
              {vi.common.retry}
            </button>
          )}
          <Link to="/viec-lam" className="btn btn-sm btn-outline-secondary">
            {t.findOther}
          </Link>
        </div>
      </>
    );
  }
  if (!data) {
    return (
      <div className="placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        <span className="placeholder col-6 d-block mb-3" style={{ height: 28 }} />
        <div className="row g-4">
          <div className="col-lg-8">
            {[0, 1, 2].map((i) => (
              <span key={i} className="placeholder w-100 rounded d-block mb-3" style={{ height: 140 }} />
            ))}
          </div>
          <div className="col-lg-4">
            <span className="placeholder w-100 rounded d-block" style={{ height: 220 }} />
          </div>
        </div>
      </div>
    );
  }

  const { eligibility, job } = data;

  // ---------- tin vừa đóng khi gửi ----------
  if (closed) {
    return (
      <>
        {topbar}
        <div className="card border-0 bg-body-tertiary text-center py-5 px-3 mb-4">
          <i className="bi bi-file-earmark-x display-5 text-body-secondary" aria-hidden="true" />
          <h2 className="h4 fw-bold mt-3">{t.jobClosedTitle}</h2>
          <p className="text-body-secondary">{t.jobClosedText}</p>
          <div>
            <Link to="/viec-lam" className="btn btn-primary">
              {t.findOther}
            </Link>
          </div>
        </div>
        {similar.data?.length > 0 && (
          <section aria-labelledby={`${baseId}-similar`}>
            <h2 id={`${baseId}-similar`} className="h5 fw-bold mb-3">
              {t.similarTitle}
            </h2>
            <div className="row row-cols-1 row-cols-md-3 g-3">
              {similar.data.map((j) => (
                <div className="col" key={j.id}>
                  <ConnectedJobCard job={j} />
                </div>
              ))}
            </div>
          </section>
        )}
      </>
    );
  }

  // ---------- không còn đủ điều kiện ----------
  if (!['eligible', 'can_reapply'].includes(eligibility.state)) {
    return (
      <>
        {topbar}
        <div className="alert alert-info d-flex flex-wrap align-items-center gap-2" role="status">
          <i className="bi bi-info-circle" aria-hidden="true" />
          <span className="me-auto">{t.notEligible[eligibility.state] ?? eligibility.message}</span>
          {eligibility.state === 'already_applied' && eligibility.applicationId && (
            <Link to={`/sinh-vien/don-ung-tuyen/${eligibility.applicationId}`} className="btn btn-sm btn-primary">
              {t.viewApplication}
            </Link>
          )}
          <Link to={jobPath} className="btn btn-sm btn-outline-secondary">
            {t.backToJob}
          </Link>
        </div>
      </>
    );
  }

  // ---------- form ứng tuyển ----------
  const { profileSummary: ps, overlap, availability } = data;
  const mySlots = fromApiSlots(availability?.slots ?? []);
  const reapplyDate = eligibility.lastWithdrawnAt ?? eligibility.lastClosedAt;
  const submitButton = (extraClass = '') => (
    <button type="button" className={`btn btn-primary btn-lg ${extraClass}`} onClick={() => setConfirmOpen(true)} disabled={submitting || upload.progress !== null}>
      {submitting ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : <i className="bi bi-send me-2" aria-hidden="true" />}
      {submitting ? t.submitting : t.submit}
    </button>
  );

  return (
    <div className="apply-page">
      {topbar}

      {eligibility.state === 'can_reapply' && reapplyDate && (
        <div className="alert alert-light border small" role="status">
          {eligibility.lastWithdrawnAt ? t.reapplyNote(formatDate(reapplyDate)) : t.reapplyNoteClosed(formatDate(reapplyDate))}
        </div>
      )}

      {networkError && (
        <div className="alert alert-danger d-flex flex-wrap align-items-center gap-2" role="alert">
          <span className="me-auto">{t.networkError}</span>
          <button type="button" className="btn btn-sm btn-danger" onClick={submit} disabled={submitting}>
            {t.retry}
          </button>
        </div>
      )}

      <div className="row g-4">
        <div className="col-lg-8">
          <fieldset disabled={submitting} className="min-w-0">
            <Block
              title={t.profileTitle}
              extra={
                <a href="/sinh-vien/ho-so" target="_blank" rel="noopener" className="btn btn-sm btn-outline-primary">
                  <i className="bi bi-pencil me-1" aria-hidden="true" />
                  {t.editProfile}
                  <span className="visually-hidden"> {t.editProfileHint}</span>
                </a>
              }
            >
              <div className="d-flex gap-3 align-items-start">
                <Avatar url={ps.avatarUrl} name={ps.fullName} small />
                <div className="min-w-0">
                  <div className="fw-semibold">{ps.fullName || '—'}</div>
                  <div className="small text-body-secondary">{[ps.schoolName, ps.major].filter(Boolean).join(' – ') || '—'}</div>
                  <div className="d-flex flex-wrap gap-1 mt-2">
                    {ps.skills.map((s) => (
                      <span key={s.skillId} className="badge rounded-pill badge-soft badge-soft-info">
                        {s.name}
                      </span>
                    ))}
                  </div>
                  <div className="small text-body-secondary mt-1">
                    {t.skillCount(ps.skillCount)} · {t.experienceCount(ps.experienceCount)}
                  </div>
                </div>
              </div>
              <p className="small text-body-secondary mt-3 mb-0">
                <i className="bi bi-camera me-1" aria-hidden="true" />
                {t.snapshotNote}
              </p>
            </Block>

            <Block
              title={t.cvTitle}
              extra={
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={upload.pick} disabled={upload.progress !== null}>
                  {t.uploadCv}
                </button>
              }
            >
              <input {...upload.inputProps} />
              {upload.progress !== null && (
                <div className="progress mb-3" style={{ height: 6 }} role="progressbar" aria-valuenow={upload.progress} aria-valuemin={0} aria-valuemax={100} aria-label={vi.studentProfile.cv.uploading(upload.progress)}>
                  <div className="progress-bar" style={{ width: `${upload.progress}%` }} />
                </div>
              )}
              <div className="list-group" role="radiogroup" aria-label={t.cvTitle}>
                {data.cvs.map((cv) => (
                  <div key={cv.id} className="list-group-item d-flex align-items-center gap-2">
                    <input
                      className="form-check-input flex-shrink-0 mt-0"
                      type="radio"
                      name={`${baseId}-cv`}
                      id={`${baseId}-cv-${cv.id}`}
                      checked={cvChoice === cv.id}
                      onChange={() => setCvChoice(cv.id)}
                    />
                    <label className="form-check-label flex-grow-1 min-w-0" htmlFor={`${baseId}-cv-${cv.id}`}>
                      <i className="bi bi-file-earmark-pdf text-danger me-1" aria-hidden="true" />
                      <span className="text-break">{cv.title}</span>
                      {cv.isDefault && <span className="badge rounded-pill badge-soft badge-soft-success ms-2">{vi.studentProfile.cv.default}</span>}
                    </label>
                    <button type="button" className="btn btn-sm btn-link" onClick={() => viewCv(cv)}>
                      {t.viewCv}
                    </button>
                  </div>
                ))}
                <div className="list-group-item d-flex align-items-center gap-2">
                  <input
                    className="form-check-input flex-shrink-0 mt-0"
                    type="radio"
                    name={`${baseId}-cv`}
                    id={`${baseId}-cv-none`}
                    checked={cvChoice === 'none'}
                    onChange={() => setCvChoice('none')}
                  />
                  <label className="form-check-label" htmlFor={`${baseId}-cv-none`}>
                    {t.noCv}
                  </label>
                </div>
              </div>
            </Block>

            <Block title={t.scheduleTitle} extra={<MatchScore match={data.match} />}>
              {mySlots.length === 0 ? (
                <div className="alert alert-warning small">{t.noAvailability}</div>
              ) : overlap.totalSlots > 0 && overlap.matchedSlots === 0 ? (
                <div className="alert alert-warning small">{t.noOverlap}</div>
              ) : (
                overlap.totalSlots > 0 && <p className="fw-semibold">{t.overlap(overlap.matchedSlots, overlap.totalSlots)}</p>
              )}
              <WeekGrid mode="compare" value={mySlots} compareWith={job.schedules ?? []} maxHour={24} label={t.scheduleTitle} />
            </Block>

            <Block title={t.messageTitle} extra={<span className="small text-body-secondary">{t.messageOptional}</span>}>
              <label htmlFor={`${baseId}-msg`} className="visually-hidden">
                {t.messageTitle}
              </label>
              <textarea
                ref={messageRef}
                id={`${baseId}-msg`}
                className="form-control"
                rows={4}
                maxLength={maxMessage}
                value={message}
                onChange={(e) => changeMessage(e.target.value)}
                aria-describedby={`${baseId}-msg-count`}
              />
              <div id={`${baseId}-msg-count`} className="form-text text-end" aria-live="polite">
                {message.length}/{maxMessage}
              </div>
              <div className="small text-body-secondary mb-1">{t.messageChipsLabel}</div>
              <div className="d-flex flex-wrap gap-2">
                {t.messageChips.map(([label, text]) => (
                  <button
                    key={label}
                    type="button"
                    className="btn btn-sm btn-outline-secondary rounded-pill"
                    onClick={() => changeMessage(insertAtCursor(messageRef.current, message, text, maxMessage))}
                  >
                    <i className="bi bi-plus me-1" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>
            </Block>

            <p className="small d-flex flex-wrap align-items-center gap-1">
              <i className="bi bi-shield-lock text-body-secondary" aria-hidden="true" />
              <span>{data.contactSharePolicy === 'on_apply' ? t.privacyOnApply : t.privacyOnInterview}</span>
              <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setPrivacyOpen(true)}>
                · {t.changePrivacy}
              </button>
            </p>
          </fieldset>
        </div>

        <aside className="col-lg-4 d-none d-lg-block">
          <div className="apply-aside card">
            <div className="card-body d-grid gap-3">
              <JobSummary job={job} />
              {submitButton('w-100')}
            </div>
          </div>
        </aside>
      </div>

      <div className="student-sticky-bar d-lg-none">
        <div className="app-container d-flex align-items-center gap-2">
          <div className="min-w-0 me-auto small">
            <div className="fw-semibold text-truncate">{job.title}</div>
            <div className="text-success-emphasis text-truncate">{salaryText(job)}</div>
          </div>
          {submitButton('btn-md')}
        </div>
      </div>

      <ConfirmDialog
        show={confirmOpen}
        title={t.confirmTitle(job.employer?.name ?? '')}
        description={t.confirmText}
        confirmLabel={t.confirmLabel}
        onConfirm={submit}
        onCancel={() => !submitting && setConfirmOpen(false)}
      />
      <QuickProfileModal
        show={quickOpen}
        onHide={() => setQuickOpen(false)}
        onDone={() => {
          setQuickOpen(false);
          preview.reload();
        }}
      />
      <AppModal show={privacyOpen} size="lg" title={t.privacyTitle} onHide={() => setPrivacyOpen(false)}>
        <PrivacyOptions value={data.contactSharePolicy} onChange={changePrivacy} />
      </AppModal>
      {viewer}
    </div>
  );
}
