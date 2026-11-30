import { useId } from 'react';
import { Link } from 'react-router-dom';
import { useCatalog } from '../../../components/catalog/catalogCache';
import EmptyState from '../../../components/common/EmptyState';
import LoadError from '../../../components/common/LoadError';
import Pagination from '../../../components/common/Pagination';
import vi from '../../../i18n/vi';
import { formatDate, formatWaiting } from '../../../utils/format';
import { REPORT_TABS } from './reportConfig';

const t = vi.adminReports;

export function SeverityDot({ severity }) {
  return (
    <span title={t.severity[severity]}>
      <span className={`severity-dot is-${severity}`} aria-hidden="true" />
      <span className="visually-hidden">{t.severity[severity]}</span>
    </span>
  );
}

function ReportItem({ item, grouped, selected, to }) {
  return (
    <li className="list-group-item p-0">
      <Link to={to} className="queue-item" aria-current={selected ? 'true' : undefined}>
        <div className="d-flex align-items-center gap-2">
          <SeverityDot severity={item.severity} />
          <span className="small text-truncate">{grouped && item.reportCount > 1 ? item.reasons.join(', ') : item.reason}</span>
        </div>
        <div className="fw-semibold text-truncate">{item.target.title}</div>
        {item.target.type === 'job_post' && item.target.employerName && (
          <div className="small text-body-secondary text-truncate">{item.target.employerName}</div>
        )}
        <div className="mt-1 d-flex flex-wrap gap-1">
          {item.resolution || item.resolvedAt ? (
            <span className="badge rounded-pill badge-soft badge-soft-neutral">
              {t.resolutions[item.resolution] ?? vi.status.report.resolved}
              {item.resolvedAt && ` · ${formatDate(item.resolvedAt)}`}
            </span>
          ) : (
            <span className={`badge rounded-pill badge-soft badge-soft-${item.waitingHours >= 48 ? 'warning' : 'neutral'}`}>
              <i className="bi bi-clock" aria-hidden="true" />
              {t.waiting(formatWaiting(item.waitingHours))}
            </span>
          )}
          {grouped && item.reportCount > 1 && (
            <span className="badge rounded-pill badge-soft badge-soft-info">{t.groupCount(item.reportCount)}</span>
          )}
          {!grouped && item.otherOpenCount > 0 && (
            <span className="badge rounded-pill badge-soft badge-soft-info">{t.others(item.otherOpenCount)}</span>
          )}
        </div>
        {item.assignedTo && <div className="small text-body-secondary mt-1 text-truncate">{item.assignedTo.name}</div>}
      </Link>
    </li>
  );
}

/**
 * Cột hàng đợi báo cáo: tab, phạm vi, bộ lọc, gom theo đối tượng.
 * @param {object} props
 * @param {ReturnType<import('../../../hooks/useUrlFilters').default>} props.filters
 * @param {{ slug: string, tab: string }} props.active
 * @param {(slug: string) => void} props.onTabChange
 * @param {object} props.list      Kết quả useFetch
 * @param {object[]} props.items   Đã bỏ các mục vừa xử lý
 */
export default function ReportList({ filters, active, onTabChange, list, items, selectedId, linkTo, pageSize }) {
  const id = useId();
  const reasons = useCatalog('report-reasons');
  const grouped = filters.get('gom') === '1';
  const counts = list.data?.counts;
  const scopeAll = filters.get('pham-vi') === 'tat-ca';
  const hasFilters = ['ly-do', 'doi-tuong', 'tu', 'den'].some((key) => filters.get(key));
  const countOf = (tab) => {
    if (!counts) return 0;
    if (tab === 'reviewing') return counts.reviewingAll;
    return tab === 'pending' ? counts.pending : 0;
  };
  const totalPages = Math.ceil((list.data?.total ?? 0) / pageSize);

  return (
    <section className="card" aria-label={t.listLabel}>
      <div className="card-header bg-body px-2 pt-2 pb-0">
        <ul className="nav nav-tabs card-header-tabs flex-nowrap overflow-auto small" role="tablist">
          {REPORT_TABS.map((tab) => (
            <li className="nav-item" role="presentation" key={tab.slug}>
              <button
                type="button"
                role="tab"
                aria-selected={tab.slug === active.slug}
                className={`nav-link text-nowrap px-2 ${tab.slug === active.slug ? 'active' : ''}`}
                onClick={() => onTabChange(tab.slug)}
              >
                {t.tabs[tab.tab]}
                {countOf(tab.tab) > 0 && <span className="badge text-bg-light border ms-1">{countOf(tab.tab)}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="p-2 border-bottom d-grid gap-2">
        {active.tab === 'reviewing' && (
          <div className="btn-group btn-group-sm" role="group" aria-label={t.scope}>
            {[
              ['mine', '', counts?.reviewingMine],
              ['all', 'tat-ca', counts?.reviewingAll],
            ].map(([key, value, count]) => {
              const pressed = (key === 'all') === scopeAll;
              return (
                <button
                  key={key}
                  type="button"
                  className={`btn ${pressed ? 'btn-primary' : 'btn-outline-primary'}`}
                  aria-pressed={pressed}
                  onClick={() => filters.set({ 'pham-vi': value })}
                >
                  {t.scopes[key]} {count > 0 && `(${count})`}
                </button>
              );
            })}
          </div>
        )}
        <div className="form-check form-switch mb-0">
          <input
            id={`${id}-group`}
            className="form-check-input"
            type="checkbox"
            role="switch"
            checked={grouped}
            onChange={(e) => filters.set({ gom: e.target.checked ? '1' : '' })}
          />
          <label className="form-check-label small" htmlFor={`${id}-group`}>
            {t.grouped}
          </label>
        </div>
        <details className="small" open={hasFilters || undefined}>
          <summary>{t.filters}</summary>
          <div className="d-grid gap-2 mt-2">
            <select className="form-select form-select-sm" aria-label={t.reason} value={filters.get('ly-do')} onChange={(e) => filters.set({ 'ly-do': e.target.value })}>
              <option value="">{t.allReasons}</option>
              {reasons.items.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <select
              className="form-select form-select-sm"
              aria-label={t.targetType}
              value={filters.get('doi-tuong')}
              onChange={(e) => filters.set({ 'doi-tuong': e.target.value })}
            >
              <option value="">{t.allTargets}</option>
              {Object.entries(t.targets).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <div className="row g-2">
              {[
                ['tu', t.from],
                ['den', t.to],
              ].map(([key, label]) => (
                <div className="col-6" key={key}>
                  <label htmlFor={`${id}-${key}`} className="form-label mb-1">
                    {label}
                  </label>
                  <input
                    id={`${id}-${key}`}
                    type="date"
                    className="form-control form-control-sm"
                    value={filters.get(key)}
                    onChange={(e) => filters.set({ [key]: e.target.value })}
                  />
                </div>
              ))}
            </div>
            {hasFilters && (
              <button type="button" className="btn btn-sm btn-link" onClick={() => filters.set({ 'ly-do': '', 'doi-tuong': '', tu: '', den: '' })}>
                {t.clearFilters}
              </button>
            )}
          </div>
        </details>
      </div>

      <div className="queue-list-scroll">
        {list.error && <LoadError message={t.loadError} onRetry={list.reload} className="m-2 py-2 small" />}
        {!list.error && list.loading && !list.data && (
          <ul className="list-group list-group-flush placeholder-glow" aria-hidden="true">
            {[1, 2, 3, 4].map((n) => (
              <li key={n} className="list-group-item">
                <span className="placeholder col-8 d-block mb-2" />
                <span className="placeholder col-5 d-block" />
              </li>
            ))}
          </ul>
        )}
        {!list.error && list.data && items.length === 0 && !list.loading && (
          <EmptyState icon="bi-flag" title={active.tab === 'resolved' || hasFilters ? t.emptyOther : t.emptyQueue} />
        )}
        {items.length > 0 && (
          <ul className={`list-group list-group-flush ${list.loading ? 'opacity-75' : ''}`}>
            {items.map((item) => (
              <ReportItem key={item.id} item={item} grouped={grouped} selected={item.id === selectedId} to={linkTo(item.id)} />
            ))}
          </ul>
        )}
      </div>

      {totalPages > 1 && (
        <div className="card-footer bg-body">
          <Pagination totalPages={totalPages} loading={list.loading} />
        </div>
      )}
    </section>
  );
}
