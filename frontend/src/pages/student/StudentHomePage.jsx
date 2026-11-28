import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getStudentDashboard } from '../../api/dashboardApi';
import { confirmInterview } from '../../api/interviewsApi';
import StatusBadge from '../../components/common/StatusBadge';
import ConnectedJobCard from '../../components/jobs/ConnectedJobCard';
import ApplicationCard from '../../components/student/ApplicationCard';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useNow from '../../hooks/useNow';
import useStudent from '../../hooks/useStudent';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { formatRemaining, formatTime, formatTimeRange, formatWeekdayDate } from '../../utils/format';
import { CompletenessRing } from './profile/CompletenessCard';
import './Student.css';

const t = vi.studentHome;
const KIND_META = {
  interview_confirm: { icon: 'bi-calendar-event', tone: 'info' },
  offer_respond: { icon: 'bi-envelope-paper', tone: 'warning' },
  interview_soon: { icon: 'bi-alarm', tone: 'progress' },
  saved_expiring: { icon: 'bi-heart', tone: 'danger' },
};
const DAY_MS = 86_400_000;

function Section({ id, title, action, children, className = '' }) {
  return (
    <section className={`home-section ${className}`} aria-labelledby={id}>
      <div className="d-flex align-items-baseline gap-2 mb-2">
        <h2 id={id} className="h5 fw-bold mb-0 me-auto">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Một thẻ hành động trong khối "Cần bạn xử lý" */
function ActionCard({ action, now, busy, onConfirm }) {
  const meta = KIND_META[action.kind] ?? { icon: 'bi-bell', tone: 'neutral' };
  const qa = action.quickAction ?? {};
  const remaining = formatRemaining(action.dueAt, now);
  const urgent = action.expiringSoon || (action.kind === 'offer_respond' && new Date(action.dueAt) - now < DAY_MS);
  const joinOpen = qa.type === 'join_meeting' && qa.opensAt && now >= new Date(qa.opensAt) && now <= new Date(qa.closesAt);

  let buttons;
  if (action.kind === 'interview_confirm') {
    buttons = (
      <>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => onConfirm(action)} disabled={busy}>
          {busy ? <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" /> : <i className="bi bi-check2 me-1" aria-hidden="true" />}
          {t.confirm}
        </button>
        <Link to={action.linkUrl} className="btn btn-outline-primary btn-sm">
          {t.reschedule}
        </Link>
      </>
    );
  } else if (action.kind === 'offer_respond') {
    buttons = (
      <Link to={action.linkUrl} className="btn btn-primary btn-sm">
        {t.respond}
      </Link>
    );
  } else if (action.kind === 'interview_soon') {
    buttons =
      qa.type === 'join_meeting' ? (
        joinOpen ? (
          <a href={qa.url} target="_blank" rel="noopener noreferrer" className="btn btn-success btn-sm">
            <i className="bi bi-camera-video me-1" aria-hidden="true" />
            {t.join}
          </a>
        ) : (
          <>
            <button type="button" className="btn btn-outline-success btn-sm" disabled aria-describedby={`join-${action.entityId}`}>
              {t.join}
            </button>
            <span id={`join-${action.entityId}`} className="small text-body-secondary">
              {t.joinHint}
            </span>
          </>
        )
      ) : (
        qa.url && (
          <a href={qa.url} target="_blank" rel="noopener noreferrer" className="btn btn-outline-primary btn-sm">
            <i className="bi bi-signpost-split me-1" aria-hidden="true" />
            {t.directions}
          </a>
        )
      );
  } else if (action.kind === 'saved_expiring') {
    buttons = (
      <Link to={action.linkUrl} className="btn btn-primary btn-sm">
        {t.apply}
      </Link>
    );
  }

  return (
    <li className={`card home-action ${urgent ? 'is-urgent' : ''}`}>
      <div className="card-body d-flex gap-3">
        <span className={`home-action-icon badge-soft badge-soft-${meta.tone}`} aria-hidden="true">
          <i className={`bi ${meta.icon}`} />
        </span>
        <div className="flex-grow-1 min-w-0">
          <div className="d-flex flex-wrap align-items-center gap-2">
            <span className="small text-body-secondary">{t.kinds[action.kind]}</span>
            {remaining && (
              <span className={`badge rounded-pill ${urgent ? 'text-bg-warning' : 'badge-soft badge-soft-neutral'}`}>
                <i className="bi bi-hourglass-split me-1" aria-hidden="true" />
                {t.dueIn(remaining)}
              </span>
            )}
          </div>
          <h3 className="h6 fw-bold mb-1 mt-1">{action.title}</h3>
          <p className="small text-body-secondary mb-2 text-break">{action.subtitle}</p>
          <div className="d-flex flex-wrap align-items-center gap-2">{buttons}</div>
        </div>
      </div>
    </li>
  );
}

/** Trang của tôi: /sinh-vien */
export default function StudentHomePage() {
  const { user } = useAuth();
  const toast = useToast();
  const { refreshOverview } = useStudent();
  const now = useNow(30_000);
  const { data, error, reload } = useFetch(getStudentDashboard, []);
  const [busyId, setBusyId] = useState(null);
  const busyRef = useRef(false);
  const name = data?.greeting?.name || user?.displayName || '';
  useDocumentTitle(vi.studentMenu.home);

  const confirm = async (action) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(action.entityId);
    try {
      await confirmInterview(action.entityId);
      toast.success(t.confirmed);
    } catch (err) {
      toast.error(err?.code === 'INTERVIEW_NOT_EDITABLE' ? t.changed : err?.message || vi.errors.generic);
    } finally {
      busyRef.current = false;
      setBusyId(null);
      reload();
      refreshOverview();
    }
  };

  if (error && !data) {
    return (
      <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
        <span className="me-auto">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        <span className="placeholder col-6 placeholder-lg d-block mb-3" />
        {[0, 1, 2].map((i) => (
          <span key={i} className="placeholder w-100 rounded d-block mb-3" style={{ height: 110 }} />
        ))}
      </div>
    );
  }

  const actions = data.pendingActions ?? [];
  const completeness = data.completeness;

  return (
    <div className="student-home">
      <header className="mb-3">
        <h1 className="h3 fw-bold mb-1">{t.hello(name)}</h1>
        <p className={`mb-0 ${actions.length ? 'fw-semibold text-warning-emphasis' : 'text-body-secondary'}`}>{t.summary(data.pendingCount ?? actions.length)}</p>
      </header>

      <div className="home-grid">
        <div className="home-area-actions">
          {actions.length > 0 ? (
            <Section id="home-pending" title={t.pendingTitle} action={<span className="badge rounded-pill text-bg-warning">{actions.length}</span>}>
              <ul className="list-unstyled d-grid gap-2 mb-0">
                {actions.map((a) => (
                  <ActionCard key={`${a.kind}-${a.entityId}`} action={a} now={now} busy={busyId === a.entityId} onConfirm={confirm} />
                ))}
              </ul>
            </Section>
          ) : (
            <div className="card home-all-done">
              <div className="card-body d-flex flex-wrap align-items-center gap-2">
                <i className="bi bi-check2-circle text-success fs-4" aria-hidden="true" />
                <span className="me-auto">{data.allDoneMessage ?? t.allDone}</span>
                <Link to="/viec-lam?khop-lich=1" className="btn btn-sm btn-outline-primary">
                  {t.findJobs}
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="home-area-apps">
          <Section
            id="home-apps"
            title={t.applicationsTitle}
            action={
              data.activeApplicationsTotal > 0 && (
                <Link to="/sinh-vien/don-ung-tuyen" className="small">
                  {t.viewAll(data.activeApplicationsTotal)}
                </Link>
              )
            }
          >
            {data.activeApplications?.length ? (
              <div className="d-grid gap-2">
                {data.activeApplications.slice(0, 3).map((item) => (
                  <ApplicationCard key={item.id} item={item} headingLevel="h3" />
                ))}
              </div>
            ) : (
              <p className="text-body-secondary small mb-0">{t.noApplications}</p>
            )}
          </Section>
        </div>

        <div className="home-area-upcoming">
          <Section
            id="home-upcoming"
            title={t.upcomingTitle}
            action={
              <Link to="/sinh-vien/lich-phong-van" className="small">
                {t.viewCalendar}
              </Link>
            }
          >
            {data.upcomingInterviews?.length ? (
              <ul className="list-group">
                {data.upcomingInterviews.map((iv) => (
                  <li key={iv.id} className="list-group-item d-flex gap-3 align-items-center">
                    <div className="text-center home-upcoming-date">
                      <div className="small text-body-secondary">{formatWeekdayDate(iv.startsAt, true)}</div>
                      <div className="fw-bold">{formatTime(iv.startsAt)}</div>
                    </div>
                    <div className="min-w-0 flex-grow-1">
                      <div className="fw-semibold text-truncate">{iv.job.title}</div>
                      <div className="small text-body-secondary text-truncate">
                        <i className={`bi ${iv.mode === 'online' ? 'bi-camera-video' : 'bi-geo-alt'} me-1`} aria-hidden="true" />
                        <span className="visually-hidden">{vi.studentInterviews[iv.mode] ?? ''}: </span>
                        {iv.employer?.name}
                      </div>
                      <StatusBadge domain="interview" status={iv.status} audience="student" className="mt-1" />
                    </div>
                    <span className="visually-hidden">{formatTimeRange(iv.startsAt, iv.endsAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body-secondary small mb-0">{t.noUpcoming}</p>
            )}
          </Section>
        </div>

        {completeness?.show && (
          <div className="home-area-profile">
            <Section id="home-profile" title={t.completenessTitle}>
              <div className="card">
                <div className="card-body d-flex align-items-center gap-3">
                  <div className="home-ring flex-shrink-0">
                    <CompletenessRing pct={completeness.pct} />
                  </div>
                  <div className="min-w-0">
                    <p className="small mb-2">{t.completenessText(completeness.pct)}</p>
                    {completeness.topMissing && (
                      <>
                        <div className="small text-body-secondary">{t.missingTop}</div>
                        <div className="fw-semibold">{completeness.topMissing.label}</div>
                        {completeness.topMissing.benefit && <div className="small text-body-secondary mb-2">{completeness.topMissing.benefit}</div>}
                        <Link to={`/sinh-vien/ho-so?muc=${completeness.topMissing.section}`} className="btn btn-sm btn-primary">
                          {t.fillNow}
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </Section>
          </div>
        )}

        <div className="home-area-jobs">
          <Section
            id="home-jobs"
            title={t.jobsTitle}
            action={
              data.jobsForScheduleQuery && (
                <Link to="/viec-lam?khop-lich=1&sap-xep=moi" className="small">
                  {t.jobsMore}
                </Link>
              )
            }
          >
            {!data.jobsForScheduleQuery ? (
              <div className="card">
                <div className="card-body d-flex flex-wrap align-items-center gap-2">
                  <i className="bi bi-calendar-week text-primary fs-4" aria-hidden="true" />
                  <span className="me-auto">{t.noAvailability}</span>
                  <Link to="/sinh-vien/lich-ranh" className="btn btn-sm btn-primary">
                    {t.setAvailability}
                  </Link>
                </div>
              </div>
            ) : data.jobsForSchedule?.length ? (
              <div className="row row-cols-1 row-cols-md-2 g-3">
                {data.jobsForSchedule.slice(0, 4).map((job) => (
                  <div className="col" key={job.id}>
                    <ConnectedJobCard job={job} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-body-secondary small mb-0">{t.noJobs}</p>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
