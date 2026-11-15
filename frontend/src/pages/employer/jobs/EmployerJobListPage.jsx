import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as jobApi from '../../../api/jobApi';
import EmptyState from '../../../components/common/EmptyState';
import PageHeader from '../../../components/common/PageHeader';
import StatusBadge from '../../../components/common/StatusBadge';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import vi from '../../../i18n/vi';
import { daysUntil, formatDate, timeAgo } from '../../../utils/format';
import { jobSalaryText } from '../../../utils/jobFormat';
import ApiErrorAlert from '../../auth/ApiErrorAlert';
import JobActionButtons from './JobActionButtons';

const t = vi.jobs.my;
const TABS = ['all', 'open', 'pending_review', 'draft', 'paused', 'rejected', 'closed', 'hidden'];

/** Nhà tuyển dụng: danh sách tin, lọc theo trạng thái. */
export default function EmployerJobListPage() {
  useDocumentTitle(t.title);
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.includes(searchParams.get('trang-thai')) ? searchParams.get('trang-thai') : 'all';
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await jobApi.listMyJobs(tab === 'all' ? null : tab);
      setState({ loading: false, error: null, data });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  const data = state.data;
  const total = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : 0;
  const countOf = (key) => (key === 'all' ? total : (data?.counts[key] ?? 0));

  return (
    <>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        actions={
          <Link to="/ntd/tin-tuyen-dung/tao-moi" className="btn btn-primary">
            <i className="bi bi-plus-lg me-1" aria-hidden="true" />
            {t.create}
          </Link>
        }
      />

      {data && !data.canPublish && (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2">
          <i className="bi bi-shield-exclamation" aria-hidden="true" />
          <span className="flex-grow-1">{t.verifyBanner}</span>
          <Link to="/ntd/xac-minh" className="btn btn-sm btn-warning">
            {vi.jobs.form.goVerify}
          </Link>
        </div>
      )}

      <ul className="nav nav-pills flex-nowrap overflow-auto gap-1 mb-3 pb-1">
        {TABS.filter((key) => key === 'all' || key === tab || countOf(key) > 0).map((key) => (
          <li className="nav-item" key={key}>
            <button
              type="button"
              className={`nav-link text-nowrap ${key === tab ? 'active' : ''}`}
              aria-current={key === tab ? 'page' : undefined}
              onClick={() => setSearchParams(key === 'all' ? {} : { 'trang-thai': key })}
            >
              {t.tabs[key]}
              {data && <span className={`badge ms-2 ${key === tab ? 'text-bg-light' : 'text-bg-secondary'}`}>{countOf(key)}</span>}
            </button>
          </li>
        ))}
      </ul>

      {state.error && <ApiErrorAlert error={state.error} onRetry={load} />}
      {state.loading && !data && (
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      )}

      {data && data.items.length === 0 && (
        <EmptyState
          icon="bi-megaphone"
          title={total === 0 ? t.emptyTitle : t.emptyTab}
          description={total === 0 ? t.emptyText : undefined}
          action={
            total === 0 && (
              <Link to="/ntd/tin-tuyen-dung/tao-moi" className="btn btn-primary">
                {t.create}
              </Link>
            )
          }
        />
      )}

      <div className={`d-flex flex-column gap-3 ${state.loading ? 'opacity-50' : ''}`}>
        {data?.items.map((job) => {
          const days = daysUntil(job.deadline);
          return (
            <article key={job.id} className="card">
              <div className="card-body">
                <div className="d-flex flex-wrap align-items-start gap-2 mb-1">
                  <h2 className="h6 fw-semibold mb-0 flex-grow-1">
                    <Link to={`/ntd/tin-tuyen-dung/${job.id}`} className="text-body text-decoration-none">
                      {job.title}
                    </Link>
                  </h2>
                  <StatusBadge domain="job" status={job.status} audience="employer" />
                </div>
                <div className="d-flex flex-wrap gap-3 small text-body-secondary mb-2">
                  <span>
                    <i className="bi bi-cash-coin me-1" aria-hidden="true" />
                    {jobSalaryText(job)}
                  </span>
                  {job.province && (
                    <span>
                      <i className="bi bi-geo-alt me-1" aria-hidden="true" />
                      {job.province}
                    </span>
                  )}
                  {job.scheduleSummary && (
                    <span>
                      <i className="bi bi-clock me-1" aria-hidden="true" />
                      {job.scheduleSummary}
                    </span>
                  )}
                  {job.deadline && (
                    <span className={days !== null && days >= 0 && days <= 3 ? 'text-warning-emphasis fw-medium' : ''}>
                      <i className="bi bi-calendar-x me-1" aria-hidden="true" />
                      {formatDate(job.deadline)}
                    </span>
                  )}
                </div>
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <div className="small text-body-tertiary d-flex flex-wrap gap-3">
                    <span>{t.views(job.viewCount)}</span>
                    <Link to={`/ntd/ung-vien?tin=${job.id}`} className="text-reset">{t.applications(job.applicationCount)}</Link>
                    <span>{t.updated(timeAgo(job.updatedAt))}</span>
                  </div>
                  <JobActionButtons job={job} onChanged={load} canPublish={data.canPublish} />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
