import { Link } from 'react-router-dom';
import EmptyState from '../../../components/common/EmptyState';
import Pagination from '../../../components/common/Pagination';
import vi from '../../../i18n/vi';
import { formatDate } from '../../../utils/format';
import { STATUS_TABS, waitBadge } from './verificationConfig';

const t = vi.adminVerification;

/**
 * Cột danh sách hàng đợi xác minh.
 * @param {object} props
 * @param {string} props.activeSlug
 * @param {(slug: string) => void} props.onTabChange
 * @param {object[]} props.items
 * @param {number} props.total
 * @param {boolean} props.loading
 * @param {object|null} props.error
 * @param {() => void} props.onRetry
 * @param {number|null} props.selectedId
 * @param {(id: number) => string} props.linkTo
 * @param {number} props.totalPages
 */
export default function VerificationQueueList({ activeSlug, onTabChange, items, total, loading, error, onRetry, selectedId, linkTo, totalPages }) {
  const active = STATUS_TABS.find((tab) => tab.slug === activeSlug) ?? STATUS_TABS[0];

  return (
    <section className="card" aria-label={t.listLabel}>
      <div className="card-header bg-body px-2 pt-2 pb-0">
        <ul className="nav nav-tabs card-header-tabs flex-nowrap overflow-auto small" role="tablist">
          {STATUS_TABS.map((tab) => (
            <li className="nav-item" role="presentation" key={tab.slug}>
              <button
                type="button"
                role="tab"
                aria-selected={tab.slug === active.slug}
                className={`nav-link text-nowrap px-2 ${tab.slug === active.slug ? 'active' : ''}`}
                onClick={() => onTabChange(tab.slug)}
              >
                {t.tabs[tab.status]}
                {tab.slug === active.slug && total > 0 && <span className="badge text-bg-light border ms-1">{total}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="queue-list-scroll">
        {error && (
          <div className="alert alert-danger m-2 py-2 small d-flex align-items-center gap-2" role="alert">
            <span className="flex-grow-1">{t.loadError}</span>
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={onRetry}>
              {vi.common.retry}
            </button>
          </div>
        )}

        {!error && loading && items.length === 0 && (
          <ul className="list-group list-group-flush placeholder-glow" aria-hidden="true">
            {[1, 2, 3, 4].map((n) => (
              <li key={n} className="list-group-item">
                <span className="placeholder col-8 d-block mb-2" />
                <span className="placeholder col-5 d-block" />
              </li>
            ))}
          </ul>
        )}

        {!error && !loading && items.length === 0 && (
          <EmptyState
            icon={active.status === 'pending' ? 'bi-check2-all' : 'bi-inbox'}
            title={t.emptyTitle}
            description={active.status === 'pending' ? t.emptyPending : t.emptyOther}
          />
        )}

        {items.length > 0 && (
          <ul className="list-group list-group-flush">
            {items.map((item) => {
              const wait = waitBadge(item.submittedAt);
              return (
                <li key={item.id} className="list-group-item p-0">
                  <Link to={linkTo(item.id)} className="queue-item" aria-current={item.id === selectedId ? 'true' : undefined}>
                    <div className="fw-semibold text-truncate">{item.employerName}</div>
                    <div className="small text-body-secondary">
                      {vi.employerTypes[item.employerType]?.label} · {t.attempt(item.attempt)}
                    </div>
                    <div className="mt-1">
                      {item.status === 'pending' ? (
                        <span className={`badge rounded-pill badge-soft badge-soft-${wait.tone}`}>
                          <i className="bi bi-clock" aria-hidden="true" />
                          {wait.text}
                        </span>
                      ) : (
                        <span className="small text-body-secondary">{t.decided(formatDate(item.decidedAt))}</span>
                      )}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {totalPages > 1 && (
        <div className="card-footer bg-body">
          <Pagination totalPages={totalPages} loading={loading} />
        </div>
      )}
    </section>
  );
}
