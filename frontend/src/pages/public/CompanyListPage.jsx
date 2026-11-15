import { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as companyApi from '../../api/companyApi';
import * as jobApi from '../../api/jobApi';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import CompanyLogo from '../../components/companies/CompanyLogo';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import { companyPath } from '../../utils/jobFormat';
import ApiErrorAlert from '../auth/ApiErrorAlert';

const t = vi.companies;
const PAGE_SIZE = 12;

/** Trang công khai: danh sách nhà tuyển dụng đã xác minh. */
export default function CompanyListPage() {
  useDocumentTitle(t.title);
  const ids = { q: useId(), province: useId(), industry: useId(), hiring: useId() };
  const [searchParams, setSearchParams] = useSearchParams();
  const [keyword, setKeyword] = useState(searchParams.get('q') ?? '');
  const [meta, setMeta] = useState(null);
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [reload, setReload] = useState(0);
  const get = (key) => searchParams.get(key) ?? '';

  useEffect(() => {
    jobApi.getMeta().then(setMeta).catch(() => {});
  }, []);

  const query = searchParams.toString();
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(query);
    setState((prev) => ({ ...prev, loading: true, error: null }));
    companyApi
      .listCompanies({
        q: params.get('q') || undefined,
        locationId: params.get('tinh') || undefined,
        industryId: params.get('nganh') || undefined,
        hiring: params.get('dang-tuyen') === '1' ? '1' : undefined,
        page: params.get('trang') || 1,
        pageSize: PAGE_SIZE,
      })
      .then((data) => active && setState({ loading: false, error: null, data }))
      .catch((error) => active && setState({ loading: false, error, data: null }));
    return () => {
      active = false;
    };
  }, [query, reload]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('trang');
    setSearchParams(next);
  };

  const data = state.data;
  return (
    <div className="app-container py-4">
      <header className="mb-4">
        <h1 className="h3 fw-bold mb-1">{t.title}</h1>
        <p className="text-body-secondary mb-3">{t.subtitle}</p>
        <form
          className="row g-2 align-items-end"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setParam('q', keyword.trim());
          }}
        >
          <div className="col-12 col-lg-5">
            <label htmlFor={ids.q} className="form-label small fw-medium mb-1">
              {t.searchLabel}
            </label>
            <div className="d-flex gap-2">
              <input
                id={ids.q}
                className="form-control"
                placeholder={t.searchPlaceholder}
                value={keyword}
                maxLength={100}
                onChange={(e) => setKeyword(e.target.value)}
              />
              <button type="submit" className="btn btn-primary px-3">
                <i className="bi bi-search me-1" aria-hidden="true" />
                {t.search}
              </button>
            </div>
          </div>
          <div className="col-6 col-lg-3">
            <label htmlFor={ids.province} className="form-label small fw-medium mb-1">
              {vi.jobBoard.search.province}
            </label>
            <select id={ids.province} className="form-select" value={get('tinh')} onChange={(e) => setParam('tinh', e.target.value)}>
              <option value="">{t.allProvinces}</option>
              {(meta?.provinces ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-6 col-lg-3">
            <label htmlFor={ids.industry} className="form-label small fw-medium mb-1">
              {vi.jobBoard.search.industry}
            </label>
            <select id={ids.industry} className="form-select" value={get('nganh')} onChange={(e) => setParam('nganh', e.target.value)}>
              <option value="">{t.allIndustries}</option>
              {(meta?.industries ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-12 col-lg-1 d-flex align-items-center">
            <div className="form-check form-switch mb-lg-2">
              <input
                id={ids.hiring}
                className="form-check-input"
                type="checkbox"
                role="switch"
                checked={get('dang-tuyen') === '1'}
                onChange={(e) => setParam('dang-tuyen', e.target.checked ? '1' : null)}
              />
              <label htmlFor={ids.hiring} className="form-check-label small text-nowrap">
                {t.hiringOnly}
              </label>
            </div>
          </div>
        </form>
      </header>

      {data && <p className="fw-semibold">{t.total(data.total)}</p>}
      {state.error && <ApiErrorAlert error={state.error} onRetry={() => setReload((n) => n + 1)} />}
      {state.loading && !data && (
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      )}
      {data && data.items.length === 0 && <EmptyState icon="bi-building" title={t.emptyTitle} description={t.emptyText} />}

      {data && data.items.length > 0 && (
        <div className={`row row-cols-1 row-cols-md-2 row-cols-xl-3 g-3 ${state.loading ? 'opacity-50' : ''}`}>
          {data.items.map((company) => (
            <div className="col" key={company.id}>
              <article className="card h-100 position-relative">
                <div className="card-body d-flex gap-3">
                  <CompanyLogo company={company} />
                  <div className="flex-grow-1 min-w-0">
                    <h2 className="h6 fw-semibold mb-1">
                      <Link to={companyPath(company)} className="text-body text-decoration-none stretched-link">
                        {company.name}
                      </Link>
                    </h2>
                    <div className="mb-2">
                      <VerifiedBadge verifiedAt={company.verifiedAt} />
                    </div>
                    <div className="small text-body-secondary d-flex flex-column gap-1">
                      <span>
                        <i className="bi bi-shop me-1" aria-hidden="true" />
                        {t.types[company.type]}
                        {company.industry && ` · ${company.industry.name}`}
                      </span>
                      {company.province && (
                        <span>
                          <i className="bi bi-geo-alt me-1" aria-hidden="true" />
                          {company.province}
                        </span>
                      )}
                      <span className={company.openJobs > 0 ? 'text-success-emphasis fw-medium' : ''}>
                        <i className="bi bi-briefcase me-1" aria-hidden="true" />
                        {t.openJobs(company.openJobs)}
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          ))}
        </div>
      )}

      {data && data.total > PAGE_SIZE && (
        <div className="mt-4">
          <Pagination totalPages={Math.ceil(data.total / PAGE_SIZE)} />
        </div>
      )}
    </div>
  );
}
