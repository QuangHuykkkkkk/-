import { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as recruitmentApi from '../../api/recruitmentApi';
import ColumnChart from '../../components/admin/ColumnChart';
import StatTile from '../../components/admin/StatTile';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import ApiErrorAlert from '../auth/ApiErrorAlert';

const t = vi.recruit.stats;
const RANGES = [7, 30, 90];
const pct = (v) => (v === null || v === undefined ? '—' : `${v}%`);

/** Nhà tuyển dụng: thống kê tuyển dụng. */
export default function EmployerStatsPage() {
  useDocumentTitle(t.title);
  const rangeId = useId();
  const [searchParams, setSearchParams] = useSearchParams();
  const days = RANGES.includes(Number(searchParams.get('ngay'))) ? Number(searchParams.get('ngay')) : 30;
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    recruitmentApi
      .employerStats(days)
      .then((data) => active && setState({ loading: false, error: null, data }))
      .catch((error) => active && setState({ loading: false, error, data: null }));
    return () => {
      active = false;
    };
  }, [days, reload]);

  const d = state.data;
  const funnelMax = d ? Math.max(...d.funnel.map((f) => f.value), 1) : 1;

  return (
    <>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        actions={
          <div className="d-flex align-items-center gap-2">
            <label htmlFor={rangeId} className="small text-body-secondary text-nowrap">
              {vi.admin.stats.range}
            </label>
            <select id={rangeId} className="form-select form-select-sm" value={days} onChange={(e) => setSearchParams(Number(e.target.value) === 30 ? {} : { ngay: e.target.value })}>
              {RANGES.map((r) => (
                <option key={r} value={r}>
                  {vi.admin.stats.ranges[r]}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {state.error && <ApiErrorAlert error={state.error} onRetry={() => setReload((n) => n + 1)} />}
      {state.loading && !d && (
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      )}

      {d && (
        <div className={state.loading ? 'opacity-50' : ''}>
          <div className="row row-cols-1 row-cols-md-3 g-3 mb-4">
            {Object.entries(d.rates).map(([key, value]) => (
              <div className="col" key={key}>
                <StatTile label={t.rates[key]} value={pct(value)} />
              </div>
            ))}
          </div>

          <div className="row g-4 mb-4">
            <div className="col-lg-7">
              <section className="card h-100">
                <div className="card-body">
                  <ColumnChart
                    title={t.perDay}
                    data={d.applicationsPerDay}
                    summary={vi.admin.stats.total(d.applicationsPerDay.reduce((s, x) => s + x.value, 0))}
                  />
                </div>
              </section>
            </div>
            <div className="col-lg-5">
              <section className="card h-100">
                <div className="card-body">
                  <h2 className="h6 fw-semibold mb-3">{t.funnel}</h2>
                  <ol className="list-unstyled mb-0 d-flex flex-column gap-2">
                    {d.funnel.map((step) => (
                      <li key={step.key} className="small">
                        <div className="d-flex justify-content-between">
                          <span>{t.funnelSteps[step.key]}</span>
                          <span className="fw-semibold">{step.value.toLocaleString('vi-VN')}</span>
                        </div>
                        <div className="bg-body-tertiary rounded" style={{ height: 10 }} aria-hidden="true">
                          <div className="bg-primary rounded" style={{ height: 10, width: `${(step.value / funnelMax) * 100}%`, opacity: 0.85 }} />
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </section>
            </div>
          </div>

          <section className="card">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-3">{t.jobs}</h2>
              {d.jobs.length === 0 ? (
                <p className="small text-body-secondary mb-0">{t.noJobs}</p>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0 small">
                    <thead>
                      <tr>
                        <th scope="col">{t.columns.job}</th>
                        <th scope="col" className="text-end">
                          {t.columns.views}
                        </th>
                        <th scope="col" className="text-end">
                          {t.columns.applications}
                        </th>
                        <th scope="col" className="text-end">
                          {t.columns.interviewed}
                        </th>
                        <th scope="col" className="text-end">
                          {t.columns.hired}
                        </th>
                        <th scope="col" className="text-end">
                          {t.columns.applyRate}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.jobs.map((job) => (
                        <tr key={job.id}>
                          <td>
                            <Link to={`/ntd/tin-tuyen-dung/${job.id}`} className="text-decoration-none">
                              {job.title}
                            </Link>{' '}
                            <StatusBadge domain="job" status={job.status} audience="employer" />
                          </td>
                          <td className="text-end">{job.views}</td>
                          <td className="text-end">
                            <Link to={`/ntd/ung-vien?tin=${job.id}`}>{job.applications}</Link>
                          </td>
                          <td className="text-end">{job.interviewed}</td>
                          <td className="text-end">
                            {job.hired}/{job.vacancies}
                          </td>
                          <td className="text-end">{pct(job.applyRate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
