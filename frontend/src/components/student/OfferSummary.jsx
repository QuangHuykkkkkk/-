import vi from '../../i18n/vi';
import { formatDate, formatDateTime, formatSalary } from '../../utils/format';

const t = vi.applicationDetail.offer;

/**
 * Tóm tắt đề nghị nhận việc (Đợt 2 là khối giữ chỗ; Đợt 3 làm màn phản hồi đề nghị đầy đủ).
 * @param {{ offer: { salary, salaryType, startDate, respondBy } | null }} props
 */
export default function OfferSummary({ offer }) {
  if (!offer) return null;
  return (
    <div className="border rounded-3 p-3 bg-body-tertiary">
      <div className="fw-semibold mb-2">
        <i className="bi bi-envelope-paper me-2 text-warning-emphasis" aria-hidden="true" />
        {t.title}
      </div>
      <dl className="row small mb-2">
        {offer.salary !== null && (
          <>
            <dt className="col-sm-4 fw-normal text-body-secondary">{t.salary}</dt>
            <dd className="col-sm-8 fw-semibold text-success-emphasis">{formatSalary(offer.salary, offer.salary, offer.salaryType)}</dd>
          </>
        )}
        {offer.startDate && (
          <>
            <dt className="col-sm-4 fw-normal text-body-secondary">{t.startDate}</dt>
            <dd className="col-sm-8">{formatDate(offer.startDate)}</dd>
          </>
        )}
        {offer.respondBy && (
          <>
            <dt className="col-sm-4 fw-normal text-body-secondary">{t.respondBy}</dt>
            <dd className="col-sm-8">{formatDateTime(offer.respondBy)}</dd>
          </>
        )}
      </dl>
      <button type="button" className="btn btn-sm btn-outline-primary" disabled aria-describedby="offer-soon">
        {t.view}
      </button>
      <div id="offer-soon" className="small text-body-secondary mt-1">
        {t.soon}
      </div>
    </div>
  );
}
