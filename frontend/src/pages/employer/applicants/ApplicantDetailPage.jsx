import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { getApplicationCvUrl, getEmployerApplication, markApplicationSeenByEmployer, saveApplicationNote } from '../../../api/employerApplicationsApi';
import EmptyState from '../../../components/common/EmptyState';
import StatusBadge from '../../../components/common/StatusBadge';
import WeekGrid from '../../../components/common/WeekGrid';
import useDebounce from '../../../hooks/useDebounce';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import useMediaQuery from '../../../hooks/useMediaQuery';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { fromApiSlots } from '../../../utils/availability';
import { disposeOverlay, Offcanvas } from '../../../utils/bootstrap';
import { formatDate, formatDateTime, formatTime, formatTimeRange, timeAgo } from '../../../utils/format';
import { getStatusMeta } from '../../../utils/status';
import ApplicantActions from './ApplicantActions';
import InterviewActions from '../interviews/InterviewActions';
import OfferManageCard from '../offers/OfferManageCard';
import useOfferManager from '../offers/useOfferManager';
import useInterviewManager from '../interviews/useInterviewManager';
import { ApplicantAvatar } from './ApplicantCard';
import { parseApplicantParams, toApplicantApi } from './applicantsQuery';
import useApplicantTransitions from './useApplicantTransitions';
import './Applicants.css';

const t = vi.applicantDetail;
const MATCH_PARTS = ['skill', 'schedule', 'location', 'industry', 'profile'];

/** Phím tắt không chạy khi đang gõ hoặc có hộp thoại mở */
const isTyping = (event) =>
  event.target.closest?.('input, textarea, select, [contenteditable="true"]') ||
  document.body.classList.contains('modal-open') ||
  event.ctrlKey ||
  event.metaKey ||
  event.altKey;

function Block({ title, children, id }) {
  return (
    <section className="card mb-3" aria-labelledby={id}>
      <div className="card-body">
        <h2 id={id} className="h6 fw-bold mb-3">
          {title}
        </h2>
        {children}
      </div>
    </section>
  );
}

function MatchBlock({ data }) {
  const { match, application } = data;
  // Không có điểm (thiếu dữ liệu hoặc ứng viên tắt tính điểm)
  if (!match && application.matchScore === null) return <p className="mb-0">{vi.applicants.scoreNone}</p>;
  if (!match) return <p className="text-body-secondary mb-0">{t.matchNone}</p>;
  return (
    <>
      <div className="d-flex align-items-baseline gap-2 mb-2">
        <span className="display-6 fw-bold">{Math.round(match.total)}</span>
        <span className="text-body-secondary">/ 100</span>
      </div>
      {data.matchNote && (
        <div className="alert alert-warning small py-2" role="note">
          <i className="bi bi-exclamation-triangle me-1" aria-hidden="true" />
          {data.matchNote}
        </div>
      )}
      <dl className="mb-2">
        {MATCH_PARTS.map((key) => {
          const value = match[key];
          return (
            <div key={key} className="row g-2 align-items-center mb-1">
              <dt className="col-4 col-sm-3 fw-normal small">{t.matchParts[key]}</dt>
              <dd className="col mb-0">
                {value === null || value === undefined ? (
                  <span className="small text-body-secondary">{t.notApplicable}</span>
                ) : (
                  <div className="d-flex align-items-center gap-2">
                    <div className="progress match-bar flex-grow-1" role="progressbar" aria-label={t.matchParts[key]} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
                      <div className="progress-bar" style={{ width: `${value}%` }} />
                    </div>
                    <span className="small fw-semibold" style={{ minWidth: '2.5rem' }}>
                      {Math.round(value)}%
                    </span>
                  </div>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="small text-body-secondary mb-0">
        <i className="bi bi-info-circle me-1" aria-hidden="true" />
        {data.scoreNote}
      </p>
    </>
  );
}

/** Trình xem CV nhúng (link có hạn, mỗi lượt xem được ghi nhật ký) */
function CvViewer({ cv, applicationId, note }) {
  const [state, setState] = useState({ url: null, error: false });
  useEffect(() => {
    if (!cv?.fileId) return undefined;
    let active = true;
    getApplicationCvUrl(cv.fileId, applicationId)
      .then((r) => active && setState({ url: r.url, error: false }))
      .catch(() => active && setState({ url: null, error: true }));
    return () => {
      active = false;
    };
  }, [cv?.fileId, applicationId]);

  if (!cv) return <p className="text-body-secondary mb-0">{note}</p>;
  return (
    <>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        <i className="bi bi-file-earmark-pdf text-danger fs-4" aria-hidden="true" />
        <span className="fw-semibold me-auto">{cv.title}</span>
        {state.url && (
          <a className="btn btn-sm btn-outline-secondary" href={state.url} target="_blank" rel="noopener noreferrer">
            <i className="bi bi-box-arrow-up-right me-1" aria-hidden="true" />
            {t.openNewTab}
          </a>
        )}
      </div>
      {state.error && <div className="alert alert-danger small">{t.cvLoadFailed}</div>}
      {state.url ? (
        <iframe src={state.url} title={`${t.cv}: ${cv.title}`} className="applicant-cv-frame" />
      ) : (
        !state.error && <div className="placeholder-glow"><span className="placeholder w-100 rounded d-block" style={{ height: 240 }} /></div>
      )}
      <p className="small text-body-secondary mt-2 mb-0">
        <i className="bi bi-journal-text me-1" aria-hidden="true" />
        {note}
      </p>
    </>
  );
}

/** Ghi chú chưa lưu được, theo mã đơn: mở lại hồ sơ thì hiện lại và tự lưu tiếp */
const unsavedNotes = new Map();
/** Gửi lần lượt để bản cũ không ghi đè bản mới khi hai lần lưu sát nhau */
let noteQueue = Promise.resolve();

const queueNoteSave = (applicationId, text) => {
  const run = noteQueue.then(() => saveApplicationNote(applicationId, text));
  noteQueue = run.catch(() => {});
  return run;
};

/** Ghi chú nội bộ: tự lưu khi ngừng gõ, khi rời ô nhập và khi rời trang */
function InternalNote({ applicationId, initial, initialSavedAt, onSaved }) {
  const id = useId();
  const toast = useToast();
  const [text, setText] = useState(unsavedNotes.get(applicationId) ?? initial ?? '');
  const [status, setStatus] = useState({ state: 'idle', at: initialSavedAt });
  const debounced = useDebounce(text, 800);
  const latest = useRef(text);
  const requested = useRef(initial ?? ''); // nội dung đã lưu hoặc đang gửi
  const mounted = useRef(true);

  const change = (value) => {
    latest.current = value;
    unsavedNotes.set(applicationId, value);
    setText(value);
  };

  const save = () => {
    const value = latest.current;
    if (value === requested.current) {
      if (unsavedNotes.get(applicationId) === value && status.state !== 'saving') unsavedNotes.delete(applicationId);
      return;
    }
    requested.current = value;
    if (mounted.current) setStatus((s) => ({ ...s, state: 'saving' }));
    queueNoteSave(applicationId, value)
      .then((r) => {
        const at = r.internalNoteUpdatedAt ?? new Date().toISOString();
        if (unsavedNotes.get(applicationId) === value) unsavedNotes.delete(applicationId);
        onSaved(applicationId, value, at);
        if (mounted.current && requested.current === value) setStatus({ state: 'saved', at });
      })
      .catch(() => {
        if (requested.current !== value) return;
        requested.current = null;
        if (mounted.current) setStatus((s) => ({ ...s, state: 'error' }));
        else toast.error(t.noteLeaveFailed);
      });
  };
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    saveRef.current();
  }, [debounced]);

  useEffect(() => {
    mounted.current = true;
    const onBeforeUnload = (event) => {
      if (!unsavedNotes.has(applicationId)) return;
      saveRef.current();
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      mounted.current = false;
      saveRef.current();
    };
  }, [applicationId]);

  return (
    <div>
      <label htmlFor={id} className="form-label fw-semibold small mb-1">
        <i className="bi bi-lock me-1" aria-hidden="true" />
        {t.note}
      </label>
      <textarea id={id} className="form-control form-control-sm" rows={3} maxLength={5000} value={text} onChange={(e) => change(e.target.value)} onBlur={save} aria-describedby={`${id}-hint`} />
      <div id={`${id}-hint`} className="form-text" aria-live="polite">
        {status.state === 'saving' && t.noteSaving}
        {status.state === 'error' && <span className="text-danger">{t.noteFailed}</span>}
        {status.state !== 'saving' && status.state !== 'error' && (status.at ? t.noteSaved(formatTime(status.at)) : t.noteHint)}
      </div>
    </div>
  );
}

/** Thanh xử lý: trạng thái, nút theo allowedActions, ghi chú nội bộ, lịch PV, lịch sử */
function ActionPanel({ data, handlers, busy, interviews, onNoteSaved }) {
  const app = data.application;
  return (
    <div className="d-grid gap-3">
      <div>
        <StatusBadge domain="application" status={app.status} audience="employer" size="md" />
        <div className="small text-body-secondary mt-1" title={formatDateTime(app.statusChangedAt)}>
          {t.updated(timeAgo(app.statusChangedAt))}
        </div>
      </div>
      <ApplicantActions application={{ status: app.status, allowedActions: data.allowedActions }} handlers={handlers} block busy={busy} />
      {data.endNote && (
        <div className="alert alert-secondary small mb-0" role="status">
          {data.endNote}
        </div>
      )}
      <InternalNote key={app.id} applicationId={app.id} initial={data.internalNote} initialSavedAt={data.internalNoteUpdatedAt} onSaved={onNoteSaved} />
      <div>
        <h3 className="h6 fw-semibold small">{t.interviews}</h3>
        {data.interviews.length ? (
          <ul className="list-unstyled small d-grid gap-2 mb-0">
            {data.interviews.map((iv) => (
              <li key={iv.id} className={`border rounded-3 p-2 ${iv.status === 'cancelled' ? 'opacity-75' : ''}`}>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <span className="fw-semibold me-auto">{t.round(iv.roundNo)}</span>
                  <StatusBadge domain="interview" status={iv.status} audience="employer" />
                  {iv.result && <span className="badge rounded-pill badge-soft badge-soft-neutral">{vi.interviewsPage.resultLabels[iv.result]}</span>}
                </div>
                <div className={iv.status === 'cancelled' ? 'text-decoration-line-through' : 'fw-semibold'}>{formatTimeRange(iv.startsAt, iv.endsAt)}</div>
                <div className="text-body-secondary text-break">
                  <i className={`bi ${iv.mode === 'online' ? 'bi-camera-video' : 'bi-geo-alt'} me-1`} aria-hidden="true" />
                  {t.interviewMode[iv.mode] ?? iv.mode}
                  {iv.mode === 'online' ? (iv.meetingUrl ? ` · ${iv.meetingUrl}` : '') : iv.locationAddress ? ` · ${iv.locationAddress}` : ''}
                </div>
                {iv.pendingReschedule && (
                  <div className="text-warning-emphasis mt-1">
                    <i className="bi bi-chat-left-quote me-1" aria-hidden="true" />
                    {iv.pendingReschedule.message}
                  </div>
                )}
                {iv.cancelReason && <div className="text-body-secondary mt-1">{iv.cancelReason}</div>}
                {interviews && (
                  <div className="mt-2">
                    <InterviewActions interview={iv} candidateName={data.snapshot.fullName} manager={interviews} block />
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="small text-body-secondary mb-0">{t.noInterviews}</p>
        )}
      </div>
      <div>
        <h3 className="h6 fw-semibold small">{t.history}</h3>
        <ol className="history-timeline small">
          {data.history.map((h) => (
            <li key={h.id}>
              <div className="fw-semibold">
                {h.fromStatus ? `${getStatusMeta('application', h.fromStatus, 'employer').label} → ` : ''}
                {getStatusMeta('application', h.toStatus, 'employer').label}
              </div>
              <div className="text-body-secondary">
                {h.actorName} · {formatDateTime(h.createdAt)}
              </div>
              {h.reason && <div>{h.reason}</div>}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Thanh xử lý trên màn hình < 1200px: Offcanvas từ dưới lên */
function ActionSheet({ open, onClose, title, children }) {
  const ref = useRef(null);
  const instanceRef = useRef(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const element = ref.current;
    const instance = Offcanvas.getOrCreateInstance(element);
    instanceRef.current = instance;
    const onHidden = () => closeRef.current();
    element.addEventListener('hidden.bs.offcanvas', onHidden);
    return () => {
      element.removeEventListener('hidden.bs.offcanvas', onHidden);
      disposeOverlay(instance, element);
    };
  }, []);
  useEffect(() => {
    if (open) instanceRef.current?.show();
    else instanceRef.current?.hide();
  }, [open]);
  return (
    <div ref={ref} className="offcanvas offcanvas-bottom h-auto" style={{ maxHeight: '85vh' }} tabIndex={-1} aria-labelledby={titleId}>
      <div className="offcanvas-header border-bottom">
        <h2 id={titleId} className="offcanvas-title h6 mb-0">
          {title}
        </h2>
        <button type="button" className="btn-close" aria-label={vi.common.close} onClick={onClose} />
      </div>
      <div className="offcanvas-body">{children}</div>
    </div>
  );
}

/** Chi tiết ứng viên: /ntd/ung-vien/:applicationId */
export default function ApplicantDetailPage() {
  const { applicationId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isWide = useMediaQuery('(min-width: 1200px)');
  const listQuery = location.state?.listQuery ?? '';
  const apiFilters = toApplicantApi(parseApplicantParams(new URLSearchParams(listQuery)));
  const detail = useFetch(() => getEmployerApplication(applicationId, apiFilters), [applicationId, listQuery]);
  const data = detail.data?.application?.id === Number(applicationId) ? detail.data : null;
  const [sheetOpen, setSheetOpen] = useState(false);
  const seenFor = useRef(null);
  useDocumentTitle(data ? data.snapshot.fullName : vi.applicants.title);

  // Mở trang → đánh dấu đã xem
  useEffect(() => {
    if (!data || data.application.seenAt || seenFor.current === data.application.id) return;
    seenFor.current = data.application.id;
    markApplicationSeenByEmployer(data.application.id).catch(() => {});
  }, [data]);

  const goTo = useCallback(
    (id) => {
      if (!id) return;
      setSheetOpen(false);
      navigate(`/ntd/ung-vien/${id}`, { state: location.state });
    },
    [navigate, location.state],
  );

  // Phím tắt J / K: ứng viên tiếp / trước theo đúng danh sách + bộ lọc vừa xem
  useEffect(() => {
    const onKey = (event) => {
      if (!data || isTyping(event)) return;
      const key = event.key.toLowerCase();
      if (key === 'j') goTo(data.nav.nextId);
      else if (key === 'k') goTo(data.nav.prevId);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [data, goTo]);

  const transitions = useApplicantTransitions({
    onChanged: (next) => {
      setSheetOpen(false);
      if (next?.application) detail.setData(next);
      else detail.reload();
    },
    onStale: () => detail.reload(),
  });
  const interviewManager = useInterviewManager({
    onChanged: () => {
      setSheetOpen(false);
      detail.reload();
    },
  });
  const offerManager = useOfferManager({ onChanged: () => detail.reload() });
  // Chuyển sang ứng viên khác (J/K, trước/tiếp) → đóng form / hộp thoại lịch của ứng viên cũ
  const closeInterviews = useRef(interviewManager.closeAll);
  closeInterviews.current = interviewManager.closeAll;
  useEffect(() => {
    closeInterviews.current();
  }, [applicationId]);

  const jobId = data?.job.id ?? location.state?.jobId;
  const backTo = jobId ? `/ntd/tin/${jobId}/ung-vien${listQuery ? `?${listQuery}` : ''}` : '/ntd/tin';

  if (detail.error && !data) {
    return detail.error.status === 404 ? (
      <EmptyState icon="bi-person-x" title={t.notFound} action={<Link to="/ntd/tin" className="btn btn-primary">{vi.applicants.backToJobs}</Link>} />
    ) : (
      <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
        <span className="me-auto">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={detail.reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="row g-4 placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        <div className="col-xl-8">
          {[0, 1, 2].map((i) => (
            <span key={i} className="placeholder w-100 rounded d-block mb-3" style={{ height: 150 }} />
          ))}
        </div>
        <div className="col-xl-4 d-none d-xl-block">
          <span className="placeholder w-100 rounded d-block" style={{ height: 320 }} />
        </div>
      </div>
    );
  }

  const snap = data.snapshot;
  const name = snap.fullName;
  // Thao tác lịch mở form / hộp thoại → đóng bottom sheet trước (tránh hai lớp phủ chồng nhau)
  const closeSheetThen =
    (fn) =>
    (...args) => {
      setSheetOpen(false);
      fn(...args);
    };
  const handlers = {
    review: () => transitions.review({ id: data.application.id, version: data.application.version }, name),
    reject: () => transitions.reject({ id: data.application.id, version: data.application.version }, name),
    view_offer: data.currentOffer ? closeSheetThen(() => offerManager.view(data.currentOffer.id)) : undefined,
    send_offer: () => navigate(`/ntd/ung-vien/${data.application.id}/de-nghi`),
    revise_offer: () => navigate(`/ntd/ung-vien/${data.application.id}/de-nghi`),
    revoke_offer: data.currentOffer ? closeSheetThen(() => offerManager.revoke(data.currentOffer)) : undefined,
    schedule_interview: () => {
      setSheetOpen(false);
      interviewManager.schedule(data.application.id);
    },
  };
  const studentSlots = fromApiSlots(data.schedule.studentAvailability);
  const jobSlots = fromApiSlots(data.schedule.jobSchedules);
  const panelInterviews = {
    ...interviewManager,
    edit: closeSheetThen(interviewManager.edit),
    cancel: closeSheetThen(interviewManager.cancel),
    respond: closeSheetThen(interviewManager.respond),
    recordResult: closeSheetThen(interviewManager.recordResult),
  };
  const onNoteSaved = (id, internalNote, internalNoteUpdatedAt) =>
    detail.setData((current) => (current?.application.id === id ? { ...current, internalNote, internalNoteUpdatedAt } : current));
  const panel = <ActionPanel data={data} handlers={handlers} busy={transitions.busyId === data.application.id} interviews={panelInterviews} onNoteSaved={onNoteSaved} />;

  return (
    <div className="applicant-detail-page">
      <nav aria-label={vi.common.breadcrumb} className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <Link to={backTo} className="btn btn-sm btn-outline-secondary">
          <i className="bi bi-arrow-left me-1" aria-hidden="true" />
          {t.backToList}
        </Link>
        <span className="small text-body-secondary me-auto text-truncate">{data.job.title}</span>
        <div className="btn-group btn-group-sm" role="group" aria-label={t.shortcuts}>
          <button type="button" className="btn btn-outline-secondary" onClick={() => goTo(data.nav.prevId)} disabled={!data.nav.prevId}>
            <i className="bi bi-chevron-left" aria-hidden="true" /> {t.prev}
          </button>
          {data.nav.index && (
            <span className="btn btn-outline-secondary pe-none text-body" aria-hidden="true">
              {t.position(data.nav.index, data.nav.total)}
            </span>
          )}
          <button type="button" className="btn btn-outline-secondary" onClick={() => goTo(data.nav.nextId)} disabled={!data.nav.nextId}>
            {t.next} <i className="bi bi-chevron-right" aria-hidden="true" />
          </button>
        </div>
      </nav>

      <header className="d-flex align-items-center gap-3 mb-3">
        <ApplicantAvatar url={snap.avatarUrl} name={name} size={64} />
        <div className="min-w-0">
          <h1 className="h3 fw-bold mb-1">{name}</h1>
          <div className="text-body-secondary">{[snap.schoolName, snap.major].filter(Boolean).join(' – ')}</div>
        </div>
      </header>

      <div className="alert alert-light border small d-flex gap-2 py-2" role="note">
        <i className="bi bi-camera text-primary" aria-hidden="true" />
        <span>{t.snapshotNote(formatDate(data.snapshotAt))}</span>
      </div>

      <div className="row g-4">
        <div className={isWide ? 'col-xl-8' : 'col-12'}>
          <OfferManageCard
            applicationId={data.application.id}
            currentOffer={data.currentOffer}
            versions={data.offers}
            allowedActions={data.allowedActions}
            manager={offerManager}
          />
          <Block id="ad-basic" title={t.basic}>
            <dl className="row small mb-0">
              <dt className="col-sm-4 fw-normal text-body-secondary">{t.school}</dt>
              <dd className="col-sm-8">{[snap.schoolName, snap.major].filter(Boolean).join(' – ') || '—'}</dd>
              {snap.dateOfBirth && (
                <>
                  <dt className="col-sm-4 fw-normal text-body-secondary">{t.dateOfBirth}</dt>
                  <dd className="col-sm-8">{formatDate(snap.dateOfBirth)}</dd>
                </>
              )}
              <dt className="col-sm-4 fw-normal text-body-secondary">{t.areas}</dt>
              <dd className="col-sm-8">{data.preferredAreas.length ? data.preferredAreas.map((a) => a.name).join(' · ') : t.noAreas}</dd>
              <dt className="col-sm-4 fw-normal text-body-secondary">{t.contact}</dt>
              <dd className="col-sm-8">
                {data.contact.visible ? (
                  <>
                    {data.contact.phone && (
                      <div>
                        <i className="bi bi-telephone me-1" aria-hidden="true" />
                        <a href={`tel:${data.contact.phone}`}>{data.contact.phone}</a>
                      </div>
                    )}
                    {data.contact.email && (
                      <div>
                        <i className="bi bi-envelope me-1" aria-hidden="true" />
                        <a href={`mailto:${data.contact.email}`}>{data.contact.email}</a>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="masked">
                      <i className="bi bi-telephone me-1" aria-hidden="true" />
                      {data.contact.phoneMasked ?? '••••••••••'}
                    </div>
                    <div className="masked">
                      <i className="bi bi-envelope me-1" aria-hidden="true" />
                      {data.contact.emailMasked ?? '•••@•••'}
                    </div>
                    <div className="text-body-secondary">
                      <i className="bi bi-eye-slash me-1" aria-hidden="true" />
                      {data.contact.hint}
                    </div>
                  </>
                )}
              </dd>
              {snap.onlineProfileUrl && (
                <>
                  <dt className="col-sm-4 fw-normal text-body-secondary">{t.onlineProfile}</dt>
                  <dd className="col-sm-8 text-break">
                    <a href={snap.onlineProfileUrl} target="_blank" rel="noopener noreferrer nofollow">
                      {snap.onlineProfileUrl.replace(/^https?:\/\//, '')}
                    </a>
                  </dd>
                </>
              )}
            </dl>
            <h3 className="h6 fw-semibold small mt-3">{t.coverMessage}</h3>
            <p className="small mb-0" style={{ whiteSpace: 'pre-line' }}>
              {data.application.coverMessage || <span className="text-body-secondary">{t.noCoverMessage}</span>}
            </p>
          </Block>

          <Block id="ad-match" title={t.match}>
            <MatchBlock data={data} />
          </Block>

          <Block id="ad-schedule" title={t.schedule}>
            {data.schedule.overlap.totalSlots > 0 && (
              <p className="fw-semibold">{t.overlap(data.schedule.overlap.matchedSlots, data.schedule.overlap.totalSlots)}</p>
            )}
            <WeekGrid mode="compare" value={studentSlots} compareWith={jobSlots} maxHour={24} label={t.schedule} legends={{ mine: t.legendMine, other: t.legendJob }} />
          </Block>

          <Block id="ad-skills" title={t.skills}>
            {snap.skills.length ? (
              <ul className="list-unstyled d-flex flex-wrap gap-2 mb-2">
                {snap.skills.map((s) => (
                  <li key={s.skillId} className={`badge rounded-pill badge-md ${s.matched ? 'text-bg-primary fw-bold' : 'badge-soft badge-soft-neutral fw-normal'}`}>
                    {s.matched && <i className="bi bi-check2 me-1" aria-hidden="true" />}
                    {s.name}
                    {s.level ? ` · ${s.level}/5` : ''}
                    <span className="visually-hidden"> ({s.matched ? t.skillMatched : t.skillOther})</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small text-body-secondary">{t.noSkills}</p>
            )}
            {snap.missingJobSkills.length > 0 && (
              <p className="small mb-0">
                <span className="text-body-secondary">{t.missingSkills}:</span> {snap.missingJobSkills.map((s) => s.name).join(', ')}
              </p>
            )}
          </Block>

          <Block id="ad-exp" title={t.experiences}>
            {snap.experiences.length ? (
              <ul className="list-unstyled small d-grid gap-2 mb-0">
                {snap.experiences.map((x) => (
                  <li key={x.id}>
                    <div className="fw-semibold">
                      {x.role} · {x.organization}
                    </div>
                    <div className="text-body-secondary">
                      {x.startMonth?.slice(5, 7)}/{x.startMonth?.slice(0, 4)} – {x.isCurrent ? t.present : `${x.endMonth?.slice(5, 7)}/${x.endMonth?.slice(0, 4)}`}
                    </div>
                    {x.description && <div>{x.description}</div>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small text-body-secondary mb-0">{t.noExperiences}</p>
            )}
          </Block>

          <Block id="ad-bio" title={t.bio}>
            <p className="small mb-0" style={{ whiteSpace: 'pre-line' }}>
              {snap.bio || <span className="text-body-secondary">{t.noBio}</span>}
            </p>
          </Block>

          <Block id="ad-cv" title={t.cv}>
            <CvViewer cv={data.cv} applicationId={data.application.id} note={data.cvNote} />
          </Block>
        </div>

        {isWide && (
          <aside className="col-xl-4" aria-label={t.panel}>
            <div className="card applicant-panel">
              <div className="card-body">{panel}</div>
            </div>
          </aside>
        )}
      </div>

      {!isWide && (
        <>
          <div className="student-sticky-bar" role="region" aria-label={t.panel}>
            <div className="app-container d-flex align-items-center gap-2">
              <StatusBadge domain="application" status={data.application.status} audience="employer" />
              <span className="small text-body-secondary me-auto text-truncate">{t.updated(timeAgo(data.application.statusChangedAt))}</span>
              <button type="button" className="btn btn-primary" onClick={() => setSheetOpen(true)} aria-expanded={sheetOpen}>
                {t.actionsButton} <i className="bi bi-chevron-up ms-1" aria-hidden="true" />
              </button>
            </div>
          </div>
          <ActionSheet open={sheetOpen} onClose={() => setSheetOpen(false)} title={t.panel}>
            {panel}
          </ActionSheet>
        </>
      )}

      {offerManager.elements}
      {transitions.dialog}
      {interviewManager.elements}
    </div>
  );
}
