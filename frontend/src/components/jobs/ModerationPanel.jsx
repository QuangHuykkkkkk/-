import vi from '../../i18n/vi';
import { formatDateTime } from '../../utils/format';

const t = vi.jobs;

/** Kết quả kiểm duyệt: lý do từ chối / ẩn, dấu hiệu tự động, thời điểm gửi */
export default function ModerationPanel({ job }) {
  return (
    <section className="card mb-4">
      <div className="card-body">
        <h2 className="h6 fw-semibold mb-2">{t.detail.moderation}</h2>
        {job.rejectionReason && ['rejected', 'hidden'].includes(job.status) && (
          <div className="alert alert-danger small py-2">
            <span className="fw-semibold">{t.detail.rejectionReason}:</span> {job.rejectionReason}
          </div>
        )}
        {job.autoApproved && job.status === 'open' && (
          <p className="small text-success mb-2">
            <i className="bi bi-check-circle-fill me-1" aria-hidden="true" />
            {t.detail.autoApproved}
          </p>
        )}
        {job.moderationFlags?.length > 0 ? (
          <>
            <div className="small fw-medium mb-1">{t.detail.flags}</div>
            <ul className="small ps-3 mb-2">
              {job.moderationFlags.map((flag) => (
                <li key={flag.key} className={flag.severity === 'high' ? 'text-danger' : 'text-warning-emphasis'}>
                  {flag.message}
                </li>
              ))}
            </ul>
          </>
        ) : (
          job.status !== 'draft' && <p className="small text-body-secondary mb-2">{t.detail.noFlags}</p>
        )}
        {job.submittedAt && (
          <div className="small text-body-tertiary">
            {t.detail.submittedAt}: {formatDateTime(job.submittedAt)}
          </div>
        )}
      </div>
    </section>
  );
}

