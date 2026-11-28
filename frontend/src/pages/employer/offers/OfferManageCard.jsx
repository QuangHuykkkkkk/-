import { Link } from 'react-router-dom';
import StatusBadge from '../../../components/common/StatusBadge';
import useNow from '../../../hooks/useNow';
import vi from '../../../i18n/vi';
import { formatDate, formatDateTime, formatRemaining, formatSalary } from '../../../utils/format';

const t = vi.offerManage;
const DAY_MS = 86_400_000;

/**
 * Thẻ "Đề nghị đã gửi" trong Chi tiết ứng viên: phiên bản hiện tại, trạng thái, đếm ngược hạn phản hồi,
 * nút Xem / Sửa / Thu hồi theo allowedActions của đơn, và lịch sử phiên bản (xem lại, so sánh hai bản liền nhau).
 * @param {object} props
 * @param {number} props.applicationId
 * @param {object|null} props.currentOffer   detail.currentOffer
 * @param {object[]} props.versions          detail.offers (mới nhất trước, có changedFields)
 * @param {string[]} props.allowedActions    detail.allowedActions
 * @param {ReturnType<import('./useOfferManager').default>} props.manager
 */
export default function OfferManageCard({ applicationId, currentOffer, versions = [], allowedActions = [], manager }) {
  const now = useNow(60_000);
  if (!versions.length) return null;
  const offer = currentOffer ?? versions[0];
  const open = offer.status === 'sent';
  const remaining = open ? formatRemaining(offer.expiresAt, now) : null;
  const soon = open && new Date(offer.expiresAt) - now < DAY_MS;

  return (
    <section className="card mb-3 border-warning-subtle" aria-labelledby="offer-manage-title">
      <div className="card-body">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
          <h2 id="offer-manage-title" className="h6 fw-bold mb-0 me-auto">
            <i className="bi bi-envelope-paper me-2 text-warning-emphasis" aria-hidden="true" />
            {t.title}
          </h2>
          <span className="badge rounded-pill badge-soft badge-soft-neutral">{vi.offerLetter.version(offer.versionNo)}</span>
          <StatusBadge domain="offer" status={offer.status} audience="employer" size="md" />
        </div>

        <dl className="row small mb-2">
          <dt className="col-sm-4 fw-normal text-body-secondary">{vi.offerLetter.position}</dt>
          <dd className="col-sm-8 fw-semibold">{offer.positionTitle}</dd>
          <dt className="col-sm-4 fw-normal text-body-secondary">{vi.offerLetter.salary}</dt>
          <dd className="col-sm-8 fw-semibold text-success-emphasis">{offer.salaryAmount !== null ? formatSalary(offer.salaryAmount, offer.salaryAmount, offer.salaryUnit) : '—'}</dd>
          <dt className="col-sm-4 fw-normal text-body-secondary">{vi.offerLetter.startDate}</dt>
          <dd className="col-sm-8">{offer.startDate ? formatDate(offer.startDate) : '—'}</dd>
          <dt className="col-sm-4 fw-normal text-body-secondary">{vi.offerSummary.respondBy}</dt>
          <dd className="col-sm-8">
            {formatDateTime(offer.expiresAt)}
            {open && (
              <div className={`fw-semibold ${soon ? 'text-danger' : 'text-warning-emphasis'}`} aria-live="polite">
                <i className="bi bi-hourglass-split me-1" aria-hidden="true" />
                {remaining ? t.expiresIn(remaining) : t.expired}
              </div>
            )}
          </dd>
        </dl>
        {offer.revokedReason && <div className="alert alert-danger small py-2">{t.revokedReason(offer.revokedReason)}</div>}
        {offer.declineReason && <div className="alert alert-secondary small py-2">{t.declineReason(offer.declineReason)}</div>}

        <div className="d-flex flex-wrap gap-2">
          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => manager.view(offer.id)}>
            <i className="bi bi-eye me-1" aria-hidden="true" />
            {t.view}
          </button>
          {allowedActions.includes('revise_offer') && (
            <Link to={`/ntd/ung-vien/${applicationId}/de-nghi`} className="btn btn-sm btn-outline-primary">
              <i className="bi bi-pencil me-1" aria-hidden="true" />
              {t.revise}
            </Link>
          )}
          {allowedActions.includes('revoke_offer') && open && (
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => manager.revoke(offer)}>
              <i className="bi bi-arrow-counterclockwise me-1" aria-hidden="true" />
              {t.revoke}
            </button>
          )}
        </div>

        {versions.length > 1 && (
          <div className="mt-3">
            <h3 className="h6 fw-semibold small">{t.history}</h3>
            <ol className="list-unstyled d-grid gap-1 mb-0 offer-versions">
              {versions.map((v, i) => {
                const older = versions[i + 1];
                return (
                  <li key={v.id}>
                    <div className="d-flex flex-wrap align-items-center gap-2 border rounded-3 px-2 py-1">
                      <button type="button" className="btn btn-link btn-sm p-0 fw-semibold" onClick={() => manager.view(v.id)}>
                        {vi.offerLetter.version(v.versionNo)}
                      </button>
                      <StatusBadge domain="offer" status={v.status} audience="employer" />
                      <span className="small text-body-secondary me-auto">{formatDateTime(v.sentAt)}</span>
                      {older && (
                        <button type="button" className="btn btn-sm btn-outline-secondary py-0" onClick={() => manager.compare(older, v)} aria-label={t.compareTitle(older.versionNo, v.versionNo)}>
                          <i className="bi bi-layout-split me-1" aria-hidden="true" />
                          {t.compare} v{older.versionNo}–v{v.versionNo}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
