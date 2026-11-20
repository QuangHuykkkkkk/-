import { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { listApplications } from '../../api/applicationsApi';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import Pagination from '../../components/common/Pagination';
import StatusBadge from '../../components/common/StatusBadge';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import { ProgressDots } from '../../components/student/ApplicationProgress';
import useDebounce from '../../hooks/useDebounce';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useMediaQuery from '../../hooks/useMediaQuery';
import vi from '../../i18n/vi';
import { formatDate, formatDateTime, getInitials, timeAgo } from '../../utils/format';
import './Student.css';

const t = vi.applications;
const TABS = ['active', 'hired', 'closed'];
const PAGE_SIZE = 10;

function ApplicationCard({ item }) {
  return (
    <article className={`card app-card ${item.needsAction ? 'needs-action' : ''}`}>
      <div className="card-body d-flex gap-3">
        {item.employer.logoUrl ? (
          <img src={item.employer.logoUrl} alt="" className="app-logo" />
        ) : (
          <span className="app-logo" aria-hidden="true">
            {getInitials(item.employer.name)}
          </span>
        )}
        <div className="flex-grow-1 min-w-0">
          <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
            {item.needsAction && (
              <span className="badge rounded-pill badge-soft badge-soft-warning">
                <i className="bi bi-bell" aria-hidden="true" />
                {t.needsAction}
              </span>
            )}
            {item.hasUnseenUpdate && (
              <span className="d-inline-flex align-items-center gap-1 small text-success-emphasis fw-semibold">
                <span className="unseen-dot" aria-hidden="true" />
                {t.unseen}
              </span>
            )}
          </div>
          <h2 className="h6 fw-bold mb-1">
            <Link to={`/sinh-vien/don-ung-tuyen/${item.id}`} className="stretched-link text-decoration-none text-body">
              {item.job.title}
            </Link>
          </h2>
          <div className="small d-flex flex-wrap align-items-center gap-1 mb-2">
            <span className="text-body-secondary">{item.employer.name}</span>
            <VerifiedBadge verifiedAt={item.employer.verifiedAt} />
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
            <StatusBadge domain="application" status={item.status} audience="student" />
            <span className="small text-body-secondary">
              {t.appliedOn(formatDate(item.appliedAt))} · <span title={formatDateTime(item.statusChangedAt)}>{t.updated(timeAgo(item.statusChangedAt))}</span>
            </span>
          </div>
          <div style={{ maxWidth: 260 }}>
            <ProgressDots progress={item.progress} />
          </div>
        </div>
      </div>
    </article>
  );
}

/** Đơn ứng tuyển của tôi: /sinh-vien/don-ung-tuyen */
export default function ApplicationsPage() {
  useDocumentTitle(t.title);
  const searchId = useId();
  const sortId = useId();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.includes(searchParams.get('tab')) ? searchParams.get('tab') : 'active';
  const q = searchParams.get('q') ?? '';
  const sort = searchParams.get('sap-xep') === 'ngay-nop' ? 'applied' : 'updated';
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);

  const [searchInput, setSearchInput] = useState(q);
  const debounced = useDebounce(searchInput.trim(), 300);
  useEffect(() => setSearchInput(q), [q]);
  useEffect(() => {
    if (debounced === q) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (debounced) next.set('q', debounced);
        else next.delete('q');
        next.delete('trang');
        return next;
      },
      { replace: true },
    );
  }, [debounced, q, setSearchParams]);

  const setParam = (key, value) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete('trang');
      return next;
    });

  // Điện thoại: "Xem thêm" nối trang sau vào danh sách
  const list = useFetch(() => listApplications({ tab, q, sort, page, pageSize: PAGE_SIZE }), [tab, q, sort, page]);
  const listKey = `${tab}|${q}|${sort}`;
  const [shown, setShown] = useState({ key: null, page: 0, items: [] });
  useEffect(() => {
    const data = list.data;
    if (!data) return;
    setShown((prev) =>
      !isDesktop && prev.key === listKey && data.page === prev.page + 1
        ? { key: listKey, page: data.page, items: [...prev.items, ...data.items.filter((x) => !prev.items.some((y) => y.id === x.id))] }
        : { key: listKey, page: data.page, items: data.items },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data]);

  const counts = list.data?.counts ?? {};
  const items = !isDesktop && shown.key === listKey ? shown.items : list.data?.items ?? [];
  const totalPages = Math.ceil((list.data?.total ?? 0) / PAGE_SIZE);

  let body;
  if (list.error && !list.data) {
    body = (
      <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
        <span className="me-auto">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={list.reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  } else if (!list.data) {
    body = (
      <div className="d-grid gap-2 placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        {[0, 1, 2].map((i) => (
          <div key={i} className="card">
            <div className="card-body">
              <span className="placeholder col-6 d-block mb-2" />
              <span className="placeholder col-4 d-block mb-2" />
              <span className="placeholder col-3 d-block" />
            </div>
          </div>
        ))}
      </div>
    );
  } else if (!items.length) {
    if (q) body = <EmptyState icon="bi-search" title={t.emptyFiltered} />;
    else if (tab === 'active') {
      body = (
        <EmptyState
          icon="bi-send"
          title={t.emptyActive}
          description={t.emptyActiveText}
          action={
            <Link to="/viec-lam?khop-lich=1" className="btn btn-primary">
              <i className="bi bi-calendar-check me-1" aria-hidden="true" />
              {t.findMatching}
            </Link>
          }
        />
      );
    } else body = <EmptyState icon="bi-inbox" title={tab === 'hired' ? t.emptyHired : t.emptyClosed} />;
  } else {
    body = (
      <ul className={`list-unstyled d-grid gap-2 mb-0 ${list.loading ? 'opacity-75' : ''}`} aria-busy={list.loading}>
        {items.map((item) => (
          <li key={item.id}>
            <ApplicationCard item={item} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <PageHeader title={t.title} />
      <ul className="nav nav-pills flex-nowrap overflow-auto gap-1 mb-3 pb-1" aria-label={t.tabsLabel}>
        {TABS.map((key) => (
          <li className="nav-item" key={key}>
            <button
              type="button"
              className={`nav-link text-nowrap ${tab === key ? 'active' : ''}`}
              aria-current={tab === key ? 'true' : undefined}
              onClick={() => setParam('tab', key === 'active' ? '' : key)}
            >
              {t.tabs[key]}
              <span className={`badge rounded-pill ms-1 ${tab === key ? 'text-bg-light' : 'text-bg-secondary'}`}>{counts[key] ?? 0}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="row g-2 mb-3">
        <div className="col-sm-8">
          <label htmlFor={searchId} className="visually-hidden">
            {t.search}
          </label>
          <div className="input-group">
            <span className="input-group-text" aria-hidden="true">
              <i className="bi bi-search" />
            </span>
            <input id={searchId} type="search" className="form-control" placeholder={t.search} value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          </div>
        </div>
        <div className="col-sm-4">
          <label htmlFor={sortId} className="visually-hidden">
            {t.sort}
          </label>
          <select id={sortId} className="form-select" value={sort} onChange={(e) => setParam('sap-xep', e.target.value === 'applied' ? 'ngay-nop' : '')}>
            <option value="updated">{t.sortUpdated}</option>
            <option value="applied">{t.sortApplied}</option>
          </select>
        </div>
      </div>

      {body}

      {items.length > 0 && totalPages > 1 && (
        <div className="mt-3">
          <Pagination totalPages={totalPages} loading={list.loading} />
        </div>
      )}
    </>
  );
}
