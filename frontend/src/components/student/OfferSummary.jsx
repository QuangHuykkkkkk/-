import { Link } from 'react-router-dom';
import useNow from '../../hooks/useNow';
import vi from '../../i18n/vi';
import { formatDate, formatDateTime, formatRemaining, formatSalary } from '../../utils/format';
import StatusBadge from '../common/StatusBadge';

const t = vi.offerSummary;
const DAY_MS = 86_400_000;

/**
 * Thẻ tóm tắt đề nghị nhận việc trong Chi tiết đơn + nút "Xem và phản hồi" (thay khối giữ chỗ của Đợt 2).
 * @param {{ offer: { id, versionNo, status, salaryAmount, salaryUnit, startDate, expiresAt, linkUrl?, actionLabel? } | null }} props
 */
export default function OfferSummary({ offer }) {
  const now = useNow(60_000);
  if (!offer) return null;
  const open = offer.status === 'sent';
  const remaining = open ? formatRemaining(offer.expiresAt, now) : null;
  const soon = open && new Date(offer.expiresAt) - now < DAY_MS;
  return (
    <div className="border rounded-3 p-3 bg-body-tertiary">
      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        <span className="fw-semibold me-auto">
          <i className="bi bi-envelope-paper me-2 text-warning-emphasis" aria-hidden="true" />
          {t.title} · {t.version(offer.versionNo)}
        </span>
        <StatusBadge domain="offer" status={offer.status} audience="student" />
      </div>
      <dl className="row small mb-2">
        {offer.salaryAmount !== null && offer.salaryAmount !== undefined && (
          <>
            <dt className="col-sm-4 fw-normal text-body-secondary">{t.salary}</dt>
            <dd className="col-sm-8 fw-semibold text-success-emphasis">{formatSalary(offer.salaryAmount, offer.salaryAmount, offer.salaryUnit)}</dd>
          </>
        )}
        {offer.startDate && (
          <>
            <dt className="col-sm-4 fw-normal text-body-secondary">{t.startDate}</dt>
            <dd className="col-sm-8">{formatDate(offer.startDate)}</dd>
          </>
        )}
        {open && offer.expiresAt && (
          <>
            <dt className="col-sm-4 fw-normal text-body-secondary">{t.respondBy}</dt>
            <dd className="col-sm-8">
              {formatDateTime(offer.expiresAt)}
              {remaining && <span className={`d-block fw-semibold ${soon ? 'text-danger' : 'text-warning-emphasis'}`}>{vi.offerManage.expiresIn(remaining)}</span>}
            </dd>
          </>
        )}
      </dl>
      <Link to={offer.linkUrl ?? `/sinh-vien/de-nghi/${offer.id}`} className={`btn btn-sm ${open ? 'btn-primary' : 'btn-outline-primary'}`}>
        {open ? t.respond : t.view}
      </Link>
    </div>
  );
}
