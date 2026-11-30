import { Link, useSearchParams } from 'react-router-dom';
import { listMyReports } from '../api/reportsApi';
import EmptyState from '../components/common/EmptyState';
import PageHeader from '../components/common/PageHeader';
import Pagination from '../components/common/Pagination';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useFetch from '../hooks/useFetch';
import vi from '../i18n/vi';
import { formatDateTime } from '../utils/format';
import { STATUS_TABLE } from '../utils/status';
import '../components/reports/Reports.css';

const t = vi.myReports;
const PAGE_SIZE = 10;

/** Trạng thái phía người gửi: "Đang xem xét" (Admin dùng nhãn riêng) */
function ReportStatus({ status }) {
  const { tone, icon } = STATUS_TABLE.report[status];
  return (
    <span className={`badge rounded-pill badge-soft badge-soft-${tone}`}>
      <i className={`bi ${icon}`} aria-hidden="true" />
      {t.status[status]}
    </span>
  );
}

function ReportItem({ item }) {
  return (
    <li className="card">
      <div className="card-body">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
          <ReportStatus status={item.status} />
          <span className="small text-body-secondary">{t.sentAt(formatDateTime(item.createdAt))}</span>
        </div>
        <h2 className="h6 fw-bold mb-1">
          <span className="fw-normal text-body-secondary">{vi.reports.target[item.target.type]}: </span>
          {item.target.title}
        </h2>
        {item.target.type === 'job_post' && item.target.employerName && <div className="small text-body-secondary">{item.target.employerName}</div>}
        <div className="small mt-1">
          <span className="text-body-secondary">{t.reason}: </span>
          {item.reason}
        </div>
        {item.publicOutcome && (
          <p className="fw-semibold mt-2 mb-0">
            <i className="bi bi-check2-circle me-1" aria-hidden="true" />
            {item.publicOutcome}
          </p>
        )}
        <details className="small mt-2">
          <summary>{t.showDescription}</summary>
          <p className="report-description mt-2 mb-0">{item.description}</p>
        </details>
        {item.target.url ? (
          <Link to={item.target.url} className="small d-inline-block mt-2">
            {t.viewTarget} {vi.reports.target[item.target.type].toLowerCase()}
            <i className="bi bi-arrow-right ms-1" aria-hidden="true" />
          </Link>
        ) : (
          <div className="small text-body-secondary mt-2">{t.targetGone}</div>
        )}
      </div>
    </li>
  );
}

/** Báo cáo của tôi: /sinh-vien/bao-cao và /ntd/bao-cao */
export default function MyReportsPage() {
  useDocumentTitle(t.title);
  const [searchParams] = useSearchParams();
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);
  const { data, loading, error, reload } = useFetch(() => listMyReports({ page, pageSize: PAGE_SIZE }), [page]);

  let body;
  if (error) {
    body = (
      <div className="alert alert-danger d-flex flex-wrap align-items-center gap-2" role="alert">
        <span className="me-auto">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  } else if (!data) {
    body = (
      <div className="placeholder-glow d-grid gap-3" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        {[1, 2, 3].map((n) => (
          <span key={n} className="placeholder w-100 rounded" style={{ height: 150 }} />
        ))}
      </div>
    );
  } else if (!data.items.length) {
    body = (
      <div className="card">
        <EmptyState icon="bi-flag" title={t.empty} description={t.emptyText} />
      </div>
    );
  } else {
    body = (
      <>
        <ul className={`list-unstyled d-grid gap-3 ${loading ? 'opacity-75' : ''}`}>
          {data.items.map((item) => (
            <ReportItem key={item.id} item={item} />
          ))}
        </ul>
        <Pagination totalPages={Math.ceil(data.total / PAGE_SIZE)} loading={loading} />
      </>
    );
  }

  return (
    <div className="mx-auto" style={{ maxWidth: 800 }}>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      {body}
    </div>
  );
}
