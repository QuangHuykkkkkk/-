import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as adminApi from '../../api/adminApi';
import ColumnChart from '../../components/admin/ColumnChart';
import StatTile from '../../components/admin/StatTile';
import PageHeader from '../../components/common/PageHeader';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import { timeAgo } from '../../utils/format';
import ApiErrorAlert from '../auth/ApiErrorAlert';

const t = vi.admin.dashboard;
const TODO = [
  { key: 'verifications', to: '/admin/duyet-xac-minh', icon: 'bi-patch-check' },
  { key: 'jobs', to: '/admin/kiem-duyet-tin', icon: 'bi-shield-check' },
  { key: 'reports', to: '/admin/bao-cao-vi-pham', icon: 'bi-flag' },
];

/** Admin: trang tổng quan. */
export default function AdminDashboardPage() {
  useDocumentTitle(t.title);
  const { user } = useAuth();
  const [state, setState] = useState({ loading: true, error: null, overview: null, trend: null });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const [overview, trend] = await Promise.all([adminApi.getOverview(), adminApi.getTimeseries(30)]);
      setState({ loading: false, error: null, overview, trend });
    } catch (error) {
      setState((prev) => ({ ...prev, loading: false, error }));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const { overview: o, trend } = state;
  const header = <PageHeader title={vi.welcome.hello(user.displayName || user.email)} subtitle={t.subtitle} />;

  if (state.loading && !o) {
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

  const todo = TODO.filter((item) => o.pending[item.key] > 0);
  const series = (key) => trend.series.map((d) => ({ date: d.date, value: d[key] }));
  const total = (key) => trend.series.reduce((sum, d) => sum + d[key], 0);

  return (
    <>
      {header}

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
                <Link key={item.key} to={item.to} className="btn btn-outline-danger">
                  <i className={`bi ${item.icon} me-2`} aria-hidden="true" />
                  {t.todoItems[item.key](o.pending[item.key])}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="row row-cols-1 row-cols-sm-2 row-cols-xl-3 g-3 mb-4">
        <div className="col">
          <StatTile label={t.tiles.users} value={o.users.total} icon="bi-people" hint={t.tiles.usersHint(o.users.new7d)} to="/admin/nguoi-dung" />
        </div>
        <div className="col">
          <StatTile label={t.tiles.students} value={o.users.students} icon="bi-mortarboard" to="/admin/nguoi-dung?vai-tro=student" />
        </div>
        <div className="col">
          <StatTile
            label={t.tiles.employers}
            value={o.users.employers}
            icon="bi-building"
            hint={t.tiles.verifiedEmployers(o.employers.verified)}
            to="/admin/nguoi-dung?vai-tro=employer"
          />
        </div>
        <div className="col">
          <StatTile
            label={t.tiles.openJobs}
            value={o.jobs.published ?? 0}
            icon="bi-megaphone"
            hint={t.tiles.totalJobs(o.jobs.total)}
            to="/admin/kiem-duyet-tin?trang-thai=open"
          />
        </div>
        <div className="col">
          <StatTile
            label={t.tiles.reports}
            value={o.pending.reports}
            icon="bi-flag"
            hint={t.tiles.reportsHint(o.reports.total)}
            to="/admin/bao-cao-vi-pham"
          />
        </div>
        <div className="col">
          <StatTile label={t.tiles.locked} value={o.users.locked} icon="bi-lock" to="/admin/nguoi-dung?trang-thai=locked" />
        </div>
      </div>

      <div className="row g-4">
        <div className="col-xl-8">
          <section className="card h-100">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-baseline mb-3">
                <h2 className="h6 fw-semibold mb-0">{t.trend}</h2>
                <Link to="/admin/thong-ke" className="small">
                  {vi.admin.stats.title}
                </Link>
              </div>
              <div className="row g-4">
                <div className="col-md-6">
                  <ColumnChart title={vi.admin.stats.series.users} data={series('users')} summary={vi.admin.stats.total(total('users'))} />
                </div>
                <div className="col-md-6">
                  <ColumnChart title={vi.admin.stats.series.jobs} data={series('jobs')} summary={vi.admin.stats.total(total('jobs'))} />
                </div>
              </div>
            </div>
          </section>
        </div>
        <div className="col-xl-4">
          <section className="card h-100">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-baseline mb-2">
                <h2 className="h6 fw-semibold mb-0">{t.recent}</h2>
                <Link to="/admin/nhat-ky" className="small">
                  {t.viewAll}
                </Link>
              </div>
              {o.recentActivity.length === 0 ? (
                <p className="small text-body-secondary mb-0">{t.recentEmpty}</p>
              ) : (
                <ul className="list-unstyled mb-0 small d-flex flex-column gap-2">
                  {o.recentActivity.map((log) => (
                    <li key={log.id} className="border-bottom pb-2">
                      <div>{log.summary}</div>
                      <div className="text-body-tertiary">
                        {log.actor} · {timeAgo(log.createdAt)}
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
