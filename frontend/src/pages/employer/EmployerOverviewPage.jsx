import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as recruitmentApi from '../../api/recruitmentApi';
import StatTile from '../../components/admin/StatTile';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import { formatDateTime, timeAgo } from '../../utils/format';
import ApiErrorAlert from '../auth/ApiErrorAlert';

const t = vi.recruit.overview;

/** Nhà tuyển dụng: trang tổng quan. */
export default function EmployerOverviewPage() {
  const { user } = useAuth();
  useDocumentTitle(t.title);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      setState({ loading: false, error: null, data: await recruitmentApi.employerOverview() });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const header = (
    <PageHeader
      title={vi.welcome.hello(user.displayName || user.email)}
      subtitle={vi.welcome.employer}
      actions={
        <Link to="/ntd/tin-tuyen-dung/tao-moi" className="btn btn-primary">
          <i className="bi bi-plus-lg me-1" aria-hidden="true" />
          {t.postJob}
        </Link>
      }
    />
  );

  if (state.loading && !state.data) {
    return (
      <>
        {header}
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      </>
    );
  }
  if (state.error) {
    return (
      <>
        {header}
        <ApiErrorAlert error={state.error} onRetry={load} />
      </>
    );
  }

  const d = state.data;
  if (!d.profileComplete) {
    return (
      <>
        {header}
        <EmptyState
          icon="bi-building-add"
          title={t.needProfile}
          action={
            <Link to="/ntd/ho-so-don-vi" className="btn btn-primary">
              {vi.verification.goToProfile}
            </Link>
          }
        />
      </>
    );
  }

  const todo = [
    { key: 'newApplications', value: d.applications.applied, to: '/ntd/ung-vien?trang-thai=applied', icon: 'bi-person-plus' },
    { key: 'rescheduleRequests', value: d.rescheduleRequests, to: '/ntd/lich-phong-van?tab=requests', icon: 'bi-calendar2-week' },
    { key: 'pendingOffers', value: d.pendingOffers, to: '/ntd/de-nghi?trang-thai=pending', icon: 'bi-envelope-paper' },
    { key: 'pendingJobs', value: d.jobs.pending, to: '/ntd/tin-tuyen-dung?trang-thai=pending_review', icon: 'bi-hourglass-split' },
  ].filter((item) => item.value > 0);

  return (
    <>
      {header}

      {d.verificationStatus !== 'verified' && (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2">
          <i className="bi bi-shield-exclamation" aria-hidden="true" />
          <span className="flex-grow-1">{t.needVerify}</span>
          <StatusBadge domain="verification" status={d.verificationStatus} audience="employer" />
          <Link to="/ntd/xac-minh" className="btn btn-sm btn-warning">
            {vi.jobs.form.goVerify}
          </Link>
        </div>
      )}

      <section className="card mb-4">
        <div className="card-body">
          <h2 className="h6 fw-semibold mb-3">{t.todo}</h2>
          {todo.length === 0 ? (
            <p className="text-success mb-0">
              <i className="bi bi-check-circle-fill me-2" aria-hidden="true" />
              {t.todoEmpty}
            </p>
          ) : (
            <div className="d-flex flex-wrap gap-2">
              {todo.map((item) => (
                <Link key={item.key} to={item.to} className="btn btn-outline-primary">
                  <i className={`bi ${item.icon} me-2`} aria-hidden="true" />
                  {t.todoItems[item.key](item.value)}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="row row-cols-1 row-cols-sm-2 row-cols-xl-4 g-3 mb-4">
        <div className="col">
          <StatTile label={t.tiles.openJobs} value={d.jobs.open} icon="bi-megaphone" to="/ntd/tin-tuyen-dung?trang-thai=open" />
        </div>
        <div className="col">
          <StatTile label={t.tiles.applications} value={d.applications.total} icon="bi-people" to="/ntd/ung-vien" />
        </div>
        <div className="col">
          <StatTile label={t.tiles.interviewing} value={d.applications.interviewing} icon="bi-calendar-event" to="/ntd/lich-phong-van" />
        </div>
        <div className="col">
          <StatTile label={t.tiles.hired} value={d.applications.hired} icon="bi-person-check" to="/ntd/ung-vien?trang-thai=hired" />
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-6">
          <section className="card h-100">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-baseline mb-2">
                <h2 className="h6 fw-semibold mb-0">{t.upcoming}</h2>
                <Link to="/ntd/lich-phong-van" className="small">
                  {t.viewAll}
                </Link>
              </div>
              {d.upcomingInterviews.length === 0 ? (
                <p className="small text-body-secondary mb-0">{t.upcomingEmpty}</p>
              ) : (
                <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
                  {d.upcomingInterviews.map((i) => (
                    <li key={i.id} className="border-bottom pb-2 small">
                      <div className="d-flex justify-content-between gap-2">
                        <Link to={`/ntd/ung-vien/${i.applicationId}`} className="fw-semibold text-decoration-none">
                          {i.candidate}
                        </Link>
                        <StatusBadge domain="interview" status={i.status} audience="employer" />
                      </div>
                      <div className="text-body-secondary">
                        {formatDateTime(i.scheduledAt)} · {vi.recruit.modes[i.mode]} · {i.job}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
        <div className="col-lg-6">
          <section className="card h-100">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-baseline mb-2">
                <h2 className="h6 fw-semibold mb-0">{t.recent}</h2>
                <Link to="/ntd/ung-vien" className="small">
                  {t.viewAll}
                </Link>
              </div>
              {d.recentApplications.length === 0 ? (
                <p className="small text-body-secondary mb-0">{t.recentEmpty}</p>
              ) : (
                <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
                  {d.recentApplications.map((a) => (
                    <li key={a.id} className="border-bottom pb-2 small">
                      <div className="d-flex justify-content-between gap-2">
                        <Link to={`/ntd/ung-vien/${a.id}`} className="fw-semibold text-decoration-none">
                          {a.candidate}
                        </Link>
                        <StatusBadge domain="application" status={a.status} audience="employer" />
                      </div>
                      <div className="text-body-secondary">
                        {a.job}
                        {a.school && ` · ${a.school}`} · {timeAgo(a.appliedAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
