import { useEffect, useId, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getApplication, markApplicationSeen, withdrawApplication } from '../../api/applicationsApi';
import { getSimilarJobs } from '../../api/publicApi';
import EmptyState from '../../components/common/EmptyState';
import StatusBadge from '../../components/common/StatusBadge';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import WeekGrid from '../../components/common/WeekGrid';
import ConnectedJobCard from '../../components/jobs/ConnectedJobCard';
import JobDetailView from '../../components/jobs/JobDetailView';
import { ProgressTracker } from '../../components/student/ApplicationProgress';
import InterviewCard from '../../components/student/InterviewCard';
import OfferSummary from '../../components/student/OfferSummary';
import useCvViewer from '../../components/student/useCvViewer';
import RescheduleRequestModal from '../../components/student/RescheduleRequestModal';
import WithdrawDialog from '../../components/student/WithdrawDialog';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useStudent from '../../hooks/useStudent';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { fromApiSlots, summaryText } from '../../utils/availability';
import { formatDate, formatDateTime } from '../../utils/format';
import { getStatusMeta } from '../../utils/status';
import { Avatar } from './profile/BasicCard';
import './Student.css';

const t = vi.applicationDetail;
const monthText = (ym) => (ym ? `${ym.slice(5, 7)}/${ym.slice(0, 4)}` : '');

/** Khối "Bước tiếp theo" theo trạng thái đơn */
function NextStep({ detail, onWithdraw, onChanged, onReschedule }) {
  const { application: app, interview, offer, allowedActions, employer, job } = detail;
  const status = app.status;
  let content;
  if (status === 'interviewing') {
    content = (
      <>
        <p className="mb-2">{t.next.interviewing}</p>
        {interview && <InterviewCard interview={interview} job={job} employer={employer} compact onChanged={onChanged} onReschedule={onReschedule} />}
        <Link to="/sinh-vien/lich-phong-van" className="small d-inline-block mt-2">
          {vi.studentInterviews.title} <i className="bi bi-arrow-right" aria-hidden="true" />
        </Link>
      </>
    );
  } else if (status === 'offered') {
    content = (
      <>
        <p className="mb-2">{t.next.offered}</p>
        <OfferSummary offer={offer} />
      </>
    );
  } else if (status === 'hired') {
    const h = detail.hired;
    const hb = vi.hiredBlock;
    content = (
      <div className="hired-block text-center text-md-start">
        <div className="d-flex flex-column flex-md-row align-items-center gap-3 mb-3">
          <i className="bi bi-trophy-fill display-5 text-warning" aria-hidden="true" />
          <div>
            <h3 className="h4 fw-bold mb-1">{h?.title ?? hb.title}</h3>
            <p className="mb-0 text-body-secondary">{h?.message ?? hb.next}</p>
          </div>
        </div>
        <dl className="row small text-start mb-3">
          <dt className="col-sm-4 fw-normal text-body-secondary">{hb.position}</dt>
          <dd className="col-sm-8 fw-semibold">{h?.positionTitle ?? job.title}</dd>
          {h?.startDate && (
            <>
              <dt className="col-sm-4 fw-normal text-body-secondary">{hb.startDate}</dt>
              <dd className="col-sm-8 fw-semibold text-success-emphasis">{formatDate(h.startDate)}</dd>
            </>
          )}
          {h?.hiredAt && (
            <>
              <dt className="col-sm-4 fw-normal text-body-secondary">{hb.hiredAt}</dt>
              <dd className="col-sm-8">{formatDateTime(h.hiredAt)}</dd>
            </>
          )}
        </dl>
        {employer.contact && (
          <div className="border rounded-3 p-3 bg-body small text-start">
            <div className="fw-semibold mb-1">{hb.contact}</div>
            {employer.contact.name && <div>{employer.contact.name}</div>}
            {employer.contact.phone && (
              <div>
                <i className="bi bi-telephone me-1" aria-hidden="true" />
                <a href={`tel:${employer.contact.phone}`}>{employer.contact.phone}</a>
              </div>
            )}
            {employer.contact.email && (
              <div>
                <i className="bi bi-envelope me-1" aria-hidden="true" />
                <a href={`mailto:${employer.contact.email}`}>{employer.contact.email}</a>
              </div>
            )}
          </div>
        )}
        {offer && (
          <Link to={`/sinh-vien/de-nghi/${offer.id}`} className="btn btn-sm btn-outline-success mt-3">
            {vi.offerSummary.view}
          </Link>
        )}
      </div>
    );
  } else if (status === 'rejected') {
    content = (
      <>
        <p className="mb-2">{t.next.rejected}</p>
        {app.rejectionReasonShared && app.rejectionReason && (
          <p className="small mb-2">
            <span className="text-body-secondary">{t.rejectionReason}:</span> {app.rejectionReason}
          </p>
        )}
        <Link to={`/viec-lam?q=${encodeURIComponent(job.title)}`} className="btn btn-sm btn-outline-primary">
          {t.findSimilar}
        </Link>
      </>
    );
  } else if (status === 'withdrawn') {
    content = <p className="mb-2">{t.next.withdrawn(formatDate(app.withdrawnAt ?? app.statusChangedAt))}</p>;
  } else if (status === 'offer_declined') {
    content = <p className="mb-2">{t.next.offer_declined(formatDate(app.statusChangedAt))}</p>;
  } else {
    content = <p className="mb-2">{t.next[status]}</p>;
  }

  const canWithdraw = allowedActions.includes('withdraw');
  const pastInterview = ['interviewing', 'offered'].includes(status);
  return (
    <section className={`card mb-3 ${status === 'hired' ? 'border-success border-2 hired-card' : 'border-primary-subtle'}`} aria-labelledby="next-step-title">
      <div className="card-body">
        <h2 id="next-step-title" className={`h6 fw-bold ${status === 'hired' ? 'text-success-emphasis' : 'text-primary-emphasis'}`}>
          <i className="bi bi-signpost-split me-2" aria-hidden="true" />
          {t.nextTitle}
        </h2>
        {content}
        {allowedActions.includes('reapply') && (
          <Link to={`/viec-lam/${job.slug}-${job.id}/ung-tuyen`} className="btn btn-primary btn-sm mt-2">
            {t.reapply}
          </Link>
        )}
        {canWithdraw && (
          <div className="mt-3 pt-3 border-top">
            <button type="button" className="btn btn-outline-danger btn-sm" onClick={onWithdraw}>
              <i className="bi bi-box-arrow-left me-1" aria-hidden="true" />
              {t.withdraw}
            </button>
          </div>
        )}
        {!canWithdraw && pastInterview && <p className="text-body-secondary small mt-3 mb-0">{t.cannotWithdraw[status]}</p>}
      </div>
    </section>
  );
}

/**
 * Lý do NTD từ chối chỉ hiện khi NTD bật "Chia sẻ lý do" (rejectionReasonShared).
 * Phòng khi API lịch sử vẫn trả lý do nội bộ: ẩn ở đây.
 */
const visibleReason = (h, reasonShared) => (h.toStatus === 'rejected' && h.actor !== 'student' && !reasonShared ? null : h.reason);

function Timeline({ history, studentName, reasonShared = false }) {
  if (!history.length) return <p className="text-body-secondary">{t.historyEmpty}</p>;
  return (
    <ol className="app-timeline">
      {history.map((h) => {
        const meta = getStatusMeta('application', h.toStatus, 'student');
        return (
          <li key={h.id}>
            <span className={`icon text-${meta.tone === 'neutral' ? 'secondary' : meta.tone === 'progress' ? 'primary' : meta.tone}`} aria-hidden="true">
              <i className={`bi ${meta.icon}`} />
            </span>
            <div className="fw-semibold">{meta.label}</div>
            <div className="small text-body-secondary">
              {formatDateTime(h.createdAt)} · {h.actor === 'student' ? t.you : h.actorName || studentName}
            </div>
            {visibleReason(h, reasonShared) && <div className="small mt-1">{visibleReason(h, reasonShared)}</div>}
          </li>
        );
      })}
    </ol>
  );
}

function SnapshotTab({ detail, onViewCv }) {
  const s = detail.snapshot;
  const slots = fromApiSlots(s.availability ?? []);
  return (
    <div>
      <div className="alert alert-light border small" role="note">
        <i className="bi bi-camera me-1" aria-hidden="true" />
        {t.snapshotNote(formatDate(detail.application.appliedAt))}
      </div>
      <div className="d-flex gap-3 align-items-start mb-3">
        <Avatar url={s.avatarUrl} name={s.fullName} small />
        <div className="min-w-0">
          <div className="fw-semibold">{s.fullName}</div>
          <div className="small text-body-secondary">{[s.schoolName, s.major].filter(Boolean).join(' – ')}</div>
          <div className="small">
            {s.phone && <span className="me-3">{s.phone}</span>}
            {s.contactEmail}
          </div>
        </div>
      </div>
      {s.bio && <p className="small">{s.bio}</p>}
      {s.skills?.length > 0 && (
        <div className="mb-3">
          <h3 className="h6 fw-bold">{vi.studentProfile.sections.skills}</h3>
          <div className="d-flex flex-wrap gap-1">
            {s.skills.map((k) => (
              <span key={k.skillId} className="badge rounded-pill badge-soft badge-soft-info">
                {k.name}
                {k.level ? ` · ${k.level}/5` : ''}
              </span>
            ))}
          </div>
        </div>
      )}
      {s.experiences?.length > 0 && (
        <div className="mb-3">
          <h3 className="h6 fw-bold">{vi.studentProfile.sections.experiences}</h3>
          <ul className="list-unstyled small d-grid gap-2 mb-0">
            {s.experiences.map((x) => (
              <li key={x.id}>
                <span className="fw-semibold">{x.role}</span> · {x.organization}{' '}
                <span className="text-body-secondary">
                  ({monthText(x.startMonth)} – {x.isCurrent ? vi.studentProfile.experience.present : monthText(x.endMonth)})
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mb-3">
        <h3 className="h6 fw-bold">{t.cv}</h3>
        {s.cv ? (
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => onViewCv(s.cv)}>
            <i className="bi bi-file-earmark-pdf text-danger me-1" aria-hidden="true" />
            {s.cv.title}
          </button>
        ) : (
          <span className="small text-body-secondary">{t.noCv}</span>
        )}
      </div>
      <div className="mb-3">
        <h3 className="h6 fw-bold">{t.coverMessage}</h3>
        <p className="small mb-0" style={{ whiteSpace: 'pre-line' }}>
          {detail.application.coverMessage || <span className="text-body-secondary">{t.noCoverMessage}</span>}
        </p>
      </div>
      <h3 className="h6 fw-bold">
        {t.availability} <span className="fw-normal small text-body-secondary">· {summaryText(slots)}</span>
      </h3>
      <WeekGrid mode="view" value={slots} maxHour={24} label={t.availability} />
    </div>
  );
}

/** Chi tiết đơn: /sinh-vien/don-ung-tuyen/:id (?moi=1 → khối chúc mừng sau khi nộp) */
export default function ApplicationDetailPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const tabsId = useId();
  const { refreshOverview } = useStudent();
  const detail = useFetch(() => getApplication(id), [id]);
  const data = detail.data;
  const [tab, setTab] = useState('history');
  const [celebrate, setCelebrate] = useState(searchParams.get('moi') === '1');
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [rescheduling, setRescheduling] = useState(null);
  const seenFor = useRef(null);
  const similar = useFetch(() => (celebrate && data ? getSimilarJobs(data.job.id, 3) : Promise.resolve([])), [celebrate, data?.job.id]);
  const { open: viewCv, viewer } = useCvViewer();

  useDocumentTitle(data ? data.job.title : vi.applications.title);

  // Mở trang → đánh dấu đã xem (chấm "Mới" và badge menu biến mất)
  useEffect(() => {
    if (!data || seenFor.current === data.application.id) return;
    seenFor.current = data.application.id;
    markApplicationSeen(data.application.id)
      .then(() => refreshOverview())
      .catch(() => {});
  }, [data, refreshOverview]);

  // Vừa chấp nhận đề nghị (?tuyen=1): cập nhật badge menu, đưa khối "Đã tuyển" lên tầm nhìn, xoá tham số
  useEffect(() => {
    if (!data || searchParams.get('tuyen') !== '1') return;
    refreshOverview();
    document.getElementById('next-step-title')?.scrollIntoView({ block: 'center' });
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('tuyen');
        return next;
      },
      { replace: true },
    );
  }, [data, searchParams, setSearchParams, refreshOverview]);

  // Khối chúc mừng chỉ hiện một lần: xoá ?moi=1 khỏi URL
  useEffect(() => {
    if (searchParams.get('moi') === '1') {
      setCelebrate(true);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('moi');
          return next;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams]);

  const withdraw = async ({ reason, note }) => {
    try {
      const next = await withdrawApplication(data.application.id, { reason, note: note || undefined, version: data.application.version });
      detail.setData(next);
      setWithdrawOpen(false);
      setCelebrate(false);
      toast.success(vi.withdraw.done);
      refreshOverview();
    } catch (err) {
      setWithdrawOpen(false);
      if (err?.code === 'TRANSITION_NOT_ALLOWED' || err?.code === 'VERSION_CONFLICT') {
        toast.info(vi.withdraw.changed);
        detail.reload();
      } else {
        toast.error(err?.message || vi.student.saveFailed);
      }
    }
  };

  if (detail.error && !data) {
    return detail.error.status === 404 ? (
      <EmptyState
        icon="bi-file-earmark-x"
        title={t.notFound}
        action={
          <Link to="/sinh-vien/don-ung-tuyen" className="btn btn-primary">
            {vi.applications.title}
          </Link>
        }
      />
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
      <div className="placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        <span className="placeholder col-7 d-block mb-2" style={{ height: 28 }} />
        <span className="placeholder col-4 d-block mb-4" />
        <span className="placeholder w-100 rounded d-block mb-3" style={{ height: 90 }} />
        <span className="placeholder w-100 rounded d-block" style={{ height: 160 }} />
      </div>
    );
  }

  const { application: app, job, employer } = data;
  const jobClosed = job.currentStatus && job.currentStatus !== 'open';
  const contactLine = data.contactVisibleToEmployer
    ? app.contactSharePolicy === 'on_apply'
      ? t.contactOnApply
      : t.contactVisible
    : t.contactOnInterview;

  return (
    <>
      <nav aria-label={vi.common.breadcrumb} className="mb-2">
        <ol className="breadcrumb small mb-0">
          <li className="breadcrumb-item">
            <Link to="/sinh-vien/don-ung-tuyen">{vi.applications.title}</Link>
          </li>
          <li className="breadcrumb-item active text-truncate" aria-current="page" style={{ maxWidth: '60vw' }}>
            {job.title}
          </li>
        </ol>
      </nav>

      {celebrate && (
        <section className="card border-success mb-4" aria-labelledby="celebrate-title">
          <div className="card-body text-center py-4">
            <i className="bi bi-check-circle-fill display-4 text-success" aria-hidden="true" />
            <h2 id="celebrate-title" className="h4 fw-bold mt-2">
              {t.celebrateTitle(employer.name)}
            </h2>
            <p className="text-body-secondary mb-3">{t.celebrateText}</p>
            <div className="d-flex flex-wrap justify-content-center gap-2">
              <Link to="/sinh-vien/don-ung-tuyen" className="btn btn-primary">
                {t.myApplications}
              </Link>
              <Link to="/viec-lam" className="btn btn-outline-primary">
                {t.findMore}
              </Link>
            </div>
          </div>
        </section>
      )}

      <header className="mb-3">
        <h1 className="h3 fw-bold mb-1">
          {job.currentStatus === 'hidden' ? job.title : <Link to={`/viec-lam/${job.slug}-${job.id}`}>{job.title}</Link>}
          {jobClosed && <span className="badge rounded-pill badge-soft badge-soft-neutral ms-2 align-middle fs-6">{t.jobState[job.currentStatus] ?? t.jobClosed}</span>}
        </h1>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <span className="text-body-secondary">{employer.name}</span>
          <VerifiedBadge verifiedAt={employer.verifiedAt} />
          <StatusBadge domain="application" status={app.status} audience="student" size="md" />
          {typeof app.matchScore === 'number' && <span className="small text-body-secondary">{t.match(Math.round(app.matchScore))}</span>}
        </div>
      </header>

      <div className="card mb-3">
        <div className="card-body">
          <ProgressTracker progress={data.progress} />
        </div>
      </div>

      <NextStep detail={data} onWithdraw={() => setWithdrawOpen(true)} onChanged={detail.reload} onReschedule={setRescheduling} />

      <p className="small text-body-secondary d-flex gap-2">
        <i className="bi bi-shield-lock" aria-hidden="true" />
        <span>{contactLine}</span>
      </p>

      <ul className="nav nav-tabs mb-3 flex-nowrap overflow-auto" role="tablist" aria-label={t.tabsLabel}>
        {['history', 'snapshot', 'job'].map((key) => (
          <li className="nav-item" role="presentation" key={key}>
            <button
              type="button"
              role="tab"
              id={`${tabsId}-${key}-tab`}
              aria-controls={`${tabsId}-${key}`}
              aria-selected={tab === key}
              className={`nav-link text-nowrap ${tab === key ? 'active' : ''}`}
              onClick={() => setTab(key)}
            >
              {t.tabs[key]}
            </button>
          </li>
        ))}
      </ul>
      <div id={`${tabsId}-${tab}`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}-tab`} className="mb-4">
        {tab === 'history' && <Timeline history={data.history} studentName={data.snapshot.fullName} reasonShared={Boolean(app.rejectionReasonShared)} />}
        {tab === 'snapshot' && <SnapshotTab detail={data} onViewCv={viewCv} />}
        {tab === 'job' && (
          <>
            {job.hasNewerRevision && job.currentStatus === 'open' && (
              <div className="alert alert-info small d-flex flex-wrap gap-2 align-items-center" role="note">
                <span>{t.jobUpdated}</span>
                <Link to={`/viec-lam/${job.slug}-${job.id}`}>· {t.viewCurrent}</Link>
              </div>
            )}
            <JobDetailView
              // Phiên bản tin tại lúc nộp; bỏ thông tin liên hệ của NTD (chỉ chia sẻ khi đã tuyển)
              job={{ ...data.jobRevision, id: job.id, slug: job.slug, contactName: null, contactPhone: null, contactEmail: null }}
              employer={{ name: employer.name, verifiedAt: employer.verifiedAt, logoUrl: employer.logoUrl, slug: employer.slug }}
              mode="preview"
            />
          </>
        )}
      </div>

      {celebrate && similar.data?.length > 0 && (
        <section aria-labelledby="similar-title" className="mb-4">
          <h2 id="similar-title" className="h5 fw-bold mb-3">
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

      <WithdrawDialog show={withdrawOpen} onConfirm={withdraw} onCancel={() => setWithdrawOpen(false)} />
      <RescheduleRequestModal
        interview={rescheduling}
        onHide={() => setRescheduling(null)}
        onSent={() => {
          setRescheduling(null);
          detail.reload();
        }}
      />
      {viewer}
    </>
  );
}
