import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as jobApi from '../../api/jobApi';
import EmptyState from '../../components/common/EmptyState';
import FilterChips from '../../components/common/FilterChips';
import JobCard from '../../components/common/JobCard';
import Pagination from '../../components/common/Pagination';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import { toJobCard } from '../../utils/jobFormat';
import ApiErrorAlert from '../auth/ApiErrorAlert';

const t = vi.jobBoard.search;
const PAGE_SIZE = 12;

/** Tham số URL (tiếng Việt, dễ chia sẻ) ↔ tham số API */
const PARAMS = {
  q: 'q',
  tinh: 'locationId',
  nganh: 'industryId',
  luong: 'salaryType',
  'hinh-thuc': 'workArrangement',
  ngay: 'days',
  'sap-xep': 'sort',
  trang: 'page',
};

/** Trang công khai: tìm việc làm thêm. */
export default function JobSearchPage() {
  useDocumentTitle(t.title);
  const ids = { q: useId(), province: useId(), industry: useId(), salary: useId(), work: useId(), sort: useId() };
  const [searchParams, setSearchParams] = useSearchParams();
  const [meta, setMeta] = useState(null);
  const [keyword, setKeyword] = useState(searchParams.get('q') ?? '');
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [reload, setReload] = useState(0);

  const get = (key) => searchParams.get(key) ?? '';
  const days = get('ngay').split(',').map(Number).filter(Boolean);

  useEffect(() => {
    jobApi.getMeta().then(setMeta).catch(() => {});
  }, []);

  const query = searchParams.toString();
  useEffect(() => {
    let active = true;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    const params = Object.fromEntries(
      [...new URLSearchParams(query).entries()].filter(([key]) => PARAMS[key]).map(([key, value]) => [PARAMS[key], value]),
    );
    jobApi
      .searchJobs({ ...params, pageSize: PAGE_SIZE })
      .then((data) => active && setState({ loading: false, error: null, data }))
      .catch((error) => active && setState({ loading: false, error, data: null }));
    return () => {
      active = false;
    };
  }, [query, reload]);

  /** Đổi một bộ lọc → về trang 1 */
  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('trang');
    setSearchParams(next);
  };
  const toggleDay = (day) => {
    const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort();
    setParam('ngay', next.join(','));
  };

  const nameOf = (list, id) => list?.find((item) => String(item.id) === id)?.name;
  const chips = [
    get('q') && { key: 'q', label: `"${get('q')}"` },
    get('tinh') && { key: 'tinh', label: nameOf(meta?.provinces, get('tinh')) ?? get('tinh') },
    get('nganh') && { key: 'nganh', label: nameOf(meta?.industries, get('nganh')) ?? get('nganh') },
    get('luong') && { key: 'luong', label: vi.jobBoard.salaryTypes[get('luong')] },
    get('hinh-thuc') && { key: 'hinh-thuc', label: vi.jobBoard.workArrangements[get('hinh-thuc')] },
    days.length > 0 && { key: 'ngay', label: `${t.days}: ${days.map((d) => vi.weekGrid.daysShort[d - 1]).join(', ')}` },
  ].filter(Boolean);

  const removeChip = (key) => {
    if (key === 'q') setKeyword('');
    setParam(key, null);
  };
  const clearAll = () => {
    setKeyword('');
    setSearchParams({});
  };

  const data = state.data;
  const select = (id, label, key, options) => (
    <div className="col-6 col-lg">
      <label htmlFor={id} className="form-label small fw-medium mb-1">
        {label}
      </label>
      <select id={id} className="form-select form-select-sm" value={get(key)} onChange={(e) => setParam(key, e.target.value)}>
        <option value="">{t.any}</option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div className="app-container py-4">
      <header className="mb-4">
        <h1 className="h3 fw-bold mb-1">{t.title}</h1>
        <p className="text-body-secondary mb-3">{t.subtitle}</p>

        <form
          className="d-flex gap-2 mb-3"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setParam('q', keyword.trim());
          }}
        >
          <label htmlFor={ids.q} className="visually-hidden">
            {t.keyword}
          </label>
          <input
            id={ids.q}
            className="form-control"
            placeholder={t.keywordPlaceholder}
            value={keyword}
            maxLength={100}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <button type="submit" className="btn btn-primary px-4">
            <i className="bi bi-search me-1" aria-hidden="true" />
            {t.search}
          </button>
        </form>

        <section className="card" aria-label={t.filters}>
          <div className="card-body py-3">
            <div className="row g-2">
              {select(ids.province, t.province, 'tinh', (meta?.provinces ?? []).map((p) => [p.id, p.name]))}
              {select(ids.industry, t.industry, 'nganh', (meta?.industries ?? []).map((i) => [i.id, i.name]))}
              {select(ids.salary, t.salaryType, 'luong', Object.entries(vi.jobBoard.salaryTypes))}
              {select(ids.work, t.workArrangement, 'hinh-thuc', Object.entries(vi.jobBoard.workArrangements))}
            </div>
            <div className="d-flex flex-wrap align-items-center gap-2 mt-3">
              <span className="small fw-medium me-1">{t.days}</span>
              {vi.weekGrid.daysShort.map((label, i) => (
                <button
                  key={label}
                  type="button"
                  className={`btn btn-sm rounded-pill ${days.includes(i + 1) ? 'btn-primary' : 'btn-outline-secondary'}`}
                  aria-pressed={days.includes(i + 1)}
                  aria-label={vi.weekGrid.days[i]}
                  onClick={() => toggleDay(i + 1)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </section>
      </header>

      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex flex-wrap align-items-center gap-2">
          {data && <span className="fw-semibold">{t.results(data.total)}</span>}
          <FilterChips filters={chips} onRemove={removeChip} onClearAll={clearAll} />
        </div>
        <div className="d-flex align-items-center gap-2">
          <label htmlFor={ids.sort} className="small text-body-secondary text-nowrap">
            {t.sort}
          </label>
          <select id={ids.sort} className="form-select form-select-sm" value={get('sap-xep') || 'newest'} onChange={(e) => setParam('sap-xep', e.target.value === 'newest' ? null : e.target.value)}>
            {Object.entries(t.sorts).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state.error && <ApiErrorAlert error={state.error} onRetry={() => setReload((n) => n + 1)} />}

      {state.loading && !data && (
        <div className="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div className="col" key={i}>
              <JobCard.Skeleton />
            </div>
          ))}
        </div>
      )}

      {data && data.items.length === 0 && (
        <EmptyState
          icon="bi-search"
          title={t.emptyTitle}
          description={t.emptyText}
          action={
            chips.length > 0 && (
              <button type="button" className="btn btn-outline-primary" onClick={clearAll}>
                {t.clear}
              </button>
            )
          }
        />
      )}

      {data && data.items.length > 0 && (
        <div className={`row row-cols-1 row-cols-md-2 row-cols-xl-3 g-3 ${state.loading ? 'opacity-50' : ''}`}>
          {data.items.map((job) => (
            <div className="col" key={job.id}>
              <JobCard job={toJobCard(job)} />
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
