import { Link, useSearchParams } from 'react-router-dom';
import { listEmployerOffers } from '../../../api/offersApi';
import EmptyState from '../../../components/common/EmptyState';
import PageHeader from '../../../components/common/PageHeader';
import Pagination from '../../../components/common/Pagination';
import StatusBadge from '../../../components/common/StatusBadge';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import useMediaQuery from '../../../hooks/useMediaQuery';
import useNow from '../../../hooks/useNow';
import vi from '../../../i18n/vi';
import { formatDate, formatDateTime, formatRemaining, formatSalary } from '../../../utils/format';
import useOfferManager from './useOfferManager';

const t = vi.employerOffers;
const TABS = ['pending', 'accepted', 'declined', 'expired', 'revoked'];
const PAGE_SIZE = 20;

const salaryOf = (o) => (o.salaryAmount === null ? '—' : formatSalary(o.salaryAmount, o.salaryAmount, o.salaryUnit));

function Expires({ offer, now }) {
  const remaining = offer.status === 'sent' ? formatRemaining(offer.expiresAt, now) : null;
  return (
    <span className={offer.expiringSoon ? 'text-danger fw-semibold' : undefined} title={offer.expiringSoon ? t.expiringSoon : undefined}>
      {formatDateTime(offer.expiresAt)}
      {remaining && <span className="d-block small">{vi.offerManage.expiresIn(remaining)}</span>}
      {offer.expiringSoon && <span className="visually-hidden"> ({t.expiringSoon})</span>}
    </span>
  );
}

/** Tất cả đề nghị của NTD: /ntd/de-nghi */
export default function EmployerOffersPage() {
  useDocumentTitle(t.title);
  const isWide = useMediaQuery('(min-width: 992px)');
  const now = useNow(60_000);
  const [params, setParams] = useSearchParams();
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'pending';
  const page = Math.max(Number(params.get('trang')) || 1, 1);
  const { data, loading, error, reload } = useFetch(() => listEmployerOffers({ tab, page, pageSize: PAGE_SIZE }), [tab, page]);
  const manager = useOfferManager({ onChanged: reload });
  const items = data?.tab === tab ? data.items : null;
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  const versionButton = (o) => (
    <button type="button" className="btn btn-link btn-sm p-0" onClick={() => manager.view(o.id)} aria-label={vi.offerManage.viewTitle(o.versionNo)}>
      {t.version(o.versionNo)}
    </button>
  );

  let body;
  if (error && !items) {
    body = (
      <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
        <span className="me-auto">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  } else if (!items) {
    body = (
      <div className="placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        {[0, 1, 2].map((i) => (
          <span key={i} className="placeholder w-100 rounded d-block mb-2" style={{ height: 56 }} />
        ))}
      </div>
    );
  } else if (!items.length) {
    body = <EmptyState icon="bi-envelope-paper" title={t.empty[tab]} description={t.emptyText} />;
  } else if (isWide) {
    body = (
      <div className={`card table-responsive ${loading ? 'opacity-75' : ''}`}>
        <table className="table align-middle mb-0">
          <thead>
            <tr>
              {Object.entries(t.columns).map(([k, label]) => (
                <th key={k} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link to={`/ntd/ung-vien/${o.candidate.applicationId}`} className="fw-semibold text-decoration-none">
                    {o.candidate.name}
                  </Link>
                  <div className="small text-body-secondary">{o.positionTitle}</div>
                </td>
                <td className="small">{o.job.title}</td>
                <td className="fw-semibold text-nowrap">{salaryOf(o)}</td>
                <td className="small text-nowrap">{formatDate(o.sentAt)}</td>
                <td className="small">
                  <Expires offer={o} now={now} />
                </td>
                <td>{versionButton(o)}</td>
                <td>
                  <StatusBadge domain="offer" status={o.status} audience="employer" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  } else {
    body = (
      <ul className={`list-unstyled d-grid gap-2 mb-0 ${loading ? 'opacity-75' : ''}`}>
        {items.map((o) => (
          <li key={o.id} className="card">
            <div className="card-body">
              <div className="d-flex align-items-start gap-2">
                <div className="min-w-0 me-auto">
                  <Link to={`/ntd/ung-vien/${o.candidate.applicationId}`} className="fw-semibold text-decoration-none">
                    {o.candidate.name}
                  </Link>
                  <div className="small text-body-secondary text-truncate">{o.job.title}</div>
                </div>
                <StatusBadge domain="offer" status={o.status} audience="employer" />
              </div>
              <div className="fw-semibold text-success-emphasis mt-1">{salaryOf(o)}</div>
              <div className="small mt-1">
                <span className="text-body-secondary">{t.columns.expiresAt}: </span>
                <Expires offer={o} now={now} />
              </div>
              <div className="small text-body-secondary mt-1 d-flex gap-2">
                <span>
                  {t.columns.sentAt}: {formatDate(o.sentAt)}
                </span>
                <span aria-hidden="true">·</span>
                {versionButton(o)}
              </div>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <ul className="nav nav-pills flex-nowrap overflow-auto gap-1 mb-3 pb-1" aria-label={t.tabsLabel}>
        {TABS.map((key) => (
          <li key={key} className="nav-item">
            <button
              type="button"
              className={`nav-link text-nowrap ${tab === key ? 'active' : ''}`}
              aria-current={tab === key ? 'true' : undefined}
              onClick={() => setParams(key === 'pending' ? {} : { tab: key })}
            >
              {t.tabs[key]}
              {data?.counts && <span className={`badge rounded-pill ms-1 ${tab === key ? 'text-bg-light' : 'text-bg-secondary'}`}>{data.counts[key]}</span>}
            </button>
          </li>
        ))}
      </ul>
      {body}
      {items?.length > 0 && totalPages > 1 && (
        <div className="mt-3">
          <Pagination totalPages={totalPages} />
        </div>
      )}
      {manager.elements}
    </>
  );
}
