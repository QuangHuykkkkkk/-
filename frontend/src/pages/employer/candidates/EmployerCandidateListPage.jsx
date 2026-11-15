import { useCallback, useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as recruitmentApi from '../../../api/recruitmentApi';
import EmptyState from '../../../components/common/EmptyState';
import PageHeader from '../../../components/common/PageHeader';
import Pagination from '../../../components/common/Pagination';
import StatusBadge from '../../../components/common/StatusBadge';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import vi from '../../../i18n/vi';
import { formatDateTime, timeAgo } from '../../../utils/format';
import ApiErrorAlert from '../../auth/ApiErrorAlert';

const t = vi.recruit.candidates;
const TABS = ['all', 'applied', 'reviewing', 'shortlisted', 'interviewing', 'offered', 'hired', 'rejected', 'withdrawn'];
const PAGE_SIZE = 15;

/** Nhà tuyển dụng: danh sách ứng viên. */
export default function EmployerCandidateListPage() {
  useDocumentTitle(t.title);
  const ids = { job: useId(), q: useId() };
  const [searchParams, setSearchParams] = useSearchParams();
  const status = TABS.includes(searchParams.get('trang-thai')) ? searchParams.get('trang-thai') : 'all';
  const jobId = searchParams.get('tin') ?? '';
  const q = searchParams.get('q') ?? '';
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);
  const [keyword, setKeyword] = useState(q);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await recruitmentApi.listCandidates({
        status: status === 'all' ? undefined : status,
        jobId: jobId || undefined,
        q: q || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setState({ loading: false, error: null, data });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, [status, jobId, q, page]);

  useEffect(() => {
    load();
  }, [load]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('trang');
    setSearchParams(next);
  };

  const data = state.data;
  const total = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : 0;
  const countOf = (key) => (key === 'all' ? total : (data?.counts[key] ?? 0));

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <div className="row g-2 mb-3">
        <div className="col-md-6">
          <label htmlFor={ids.job} className="visually-hidden">
            {t.job}
          </label>
          <select id={ids.job} className="form-select" value={jobId} onChange={(e) => setParam('tin', e.target.value)}>
            <option value="">{t.allJobs}</option>
            {data?.jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.title} ({job.applications})
              </option>
            ))}
          </select>
        </div>
        <form
          className="col-md-6"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setParam('q', keyword.trim());
          }}
        >
          <label htmlFor={ids.q} className="visually-hidden">
            {t.searchPlaceholder}
          </label>
          <div className="input-group">
            <input id={ids.q} className="form-control" placeholder={t.searchPlaceholder} value={keyword} onChange={(e) => setKeyword(e.target.value)} />
            <button type="submit" className="btn btn-outline-primary" aria-label={vi.admin.common.search}>
              <i className="bi bi-search" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>

      <ul className="nav nav-pills flex-nowrap overflow-auto gap-1 mb-3 pb-1">
        {TABS.filter((key) => key === 'all' || key === status || countOf(key) > 0).map((key) => (
          <li className="nav-item" key={key}>
            <button type="button" className={`nav-link text-nowrap ${key === status ? 'active' : ''}`} onClick={() => setParam('trang-thai', key === 'all' ? null : key)}>
              {t.tabs[key]}
              {data && <span className={`badge ms-2 ${key === status ? 'text-bg-light' : 'text-bg-secondary'}`}>{countOf(key)}</span>}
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
      {data && data.items.length === 0 && <EmptyState icon="bi-people" title={t.emptyTitle} description={t.emptyText} />}

      <div className={`d-flex flex-column gap-2 ${state.loading ? 'opacity-50' : ''}`}>
        {data?.items.map((item) => (
          <article key={item.id} className="card position-relative">
            <div className="card-body d-flex flex-wrap align-items-center gap-3">
              <div className="flex-grow-1" style={{ minWidth: 220 }}>
                <h2 className="h6 fw-semibold mb-1">
                  <Link to={`/ntd/ung-vien/${item.id}`} className="stretched-link text-body text-decoration-none">
                    {item.candidate.name}
                  </Link>
                  {item.status === 'applied' && <span className="badge text-bg-danger ms-2">{vi.recruit.candidates.tabs.applied}</span>}
                </h2>
                <div className="small text-body-secondary">
                  {item.job.title}
                  {item.candidate.school && ` · ${item.candidate.school}`}
                </div>
                <div className="small text-body-tertiary">
                  {t.appliedAt(timeAgo(item.appliedAt))}
                  {item.nextInterview && ['scheduled', 'confirmed', 'reschedule_requested'].includes(item.nextInterview.status) && (
                    <span className="ms-2">
                      <i className="bi bi-calendar-event me-1" aria-hidden="true" />
                      {t.nextInterview(formatDateTime(item.nextInterview.scheduledAt))}
                    </span>
                  )}
                </div>
              </div>
              <StatusBadge domain="application" status={item.status} audience="employer" />
            </div>
          </article>
        ))}
      </div>

      {data && data.total > PAGE_SIZE && (
        <div className="mt-3">
          <Pagination totalPages={Math.ceil(data.total / PAGE_SIZE)} />
        </div>
      )}
    </>
  );
}
