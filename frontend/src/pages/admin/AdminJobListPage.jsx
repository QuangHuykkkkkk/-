import { useCallback, useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as jobApi from '../../api/jobApi';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import Pagination from '../../components/common/Pagination';
import StatusBadge from '../../components/common/StatusBadge';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import { formatDateTime } from '../../utils/format';
import { jobSalaryText } from '../../utils/jobFormat';
import ApiErrorAlert from '../auth/ApiErrorAlert';
import { RiskBadge } from './verification/verificationUi';

const t = vi.jobs.admin;
const TABS = ['pending_review', 'open', 'hidden', 'rejected', 'closed', 'all'];
const PAGE_SIZE = 10;

/** Admin: danh sách tin tuyển dụng cần kiểm duyệt. */
export default function AdminJobListPage() {
  useDocumentTitle(t.title);
  const searchId = useId();
  const [searchParams, setSearchParams] = useSearchParams();
  const status = TABS.includes(searchParams.get('trang-thai')) ? searchParams.get('trang-thai') : 'pending_review';
  const q = searchParams.get('q') ?? '';
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);
  const [keyword, setKeyword] = useState(q);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await jobApi.adminListJobs({ status, q: q || undefined, page, pageSize: PAGE_SIZE });
      setState({ loading: false, error: null, data });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, [status, q, page]);

  useEffect(() => {
    load();
  }, [load]);

  const setParams = (next) => {
    const params = { ...(status !== 'pending_review' && { 'trang-thai': status }), ...(q && { q }), ...next };
    Object.keys(params).forEach((key) => !params[key] && delete params[key]);
    setSearchParams(params);
  };

  const data = state.data;
  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3">
        <ul className="nav nav-tabs flex-nowrap overflow-auto">
          {TABS.map((tab) => (
            <li className="nav-item" key={tab}>
              <button
                type="button"
                className={`nav-link text-nowrap ${tab === status ? 'active' : ''}`}
                onClick={() => setParams({ 'trang-thai': tab === 'pending_review' ? null : tab, trang: null })}
              >
                {t.tabs[tab]}
                {tab === status && data && <span className="badge text-bg-secondary ms-2">{data.total}</span>}
              </button>
            </li>
          ))}
        </ul>
        <form
          className="d-flex gap-2"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setParams({ q: keyword.trim() || null, trang: null });
          }}
        >
          <label htmlFor={searchId} className="visually-hidden">
            {t.searchPlaceholder}
          </label>
          <input id={searchId} className="form-control form-control-sm" placeholder={t.searchPlaceholder} value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          <button type="submit" className="btn btn-sm btn-outline-primary">
            <i className="bi bi-search" aria-hidden="true" />
          </button>
        </form>
      </div>

      {state.error && <ApiErrorAlert error={state.error} onRetry={load} />}
      {state.loading && !data && (
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      )}
      {data && data.items.length === 0 && <EmptyState icon="bi-shield-check" title={t.emptyTitle} description={t.emptyText} />}

      {data && data.items.length > 0 && (
        <div className={`card ${state.loading ? 'opacity-50' : ''}`}>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">{t.columns.job}</th>
                  <th scope="col">{t.columns.employer}</th>
                  <th scope="col">{t.columns.risk}</th>
                  <th scope="col">{t.columns.flags}</th>
                  <th scope="col">{t.columns.submittedAt}</th>
                  {status === 'all' && <th scope="col">{t.columns.status}</th>}
                  <th scope="col">
                    <span className="visually-hidden">{vi.jobs.my.actions.view}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((job) => (
                  <tr key={job.id}>
                    <td>
                      <div className="fw-semibold">{job.title}</div>
                      <div className="small text-body-secondary">
                        {jobSalaryText(job)} · {job.province ?? '—'}
                      </div>
                    </td>
                    <td className="small">{job.employerName}</td>
                    <td>
                      <RiskBadge level={job.riskLevel} />
                    </td>
                    <td>{job.flagCount > 0 ? <span className="badge text-bg-warning">{job.flagCount}</span> : '—'}</td>
                    <td className="small">{formatDateTime(job.submittedAt)}</td>
                    {status === 'all' && (
                      <td>
                        <StatusBadge domain="job" status={job.status} audience="admin" />
                      </td>
                    )}
                    <td className="text-end">
                      <Link to={`/admin/kiem-duyet-tin/${job.id}`} className="btn btn-sm btn-outline-primary">
                        {vi.jobs.my.actions.view}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data && data.total > PAGE_SIZE && (
        <div className="mt-3">
          <Pagination totalPages={Math.ceil(data.total / PAGE_SIZE)} />
        </div>
      )}
    </>
  );
}
