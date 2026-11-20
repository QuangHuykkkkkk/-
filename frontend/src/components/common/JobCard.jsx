import { Link } from 'react-router-dom';
import vi from '../../i18n/vi';
import { daysUntil, formatSalary } from '../../utils/format';
import StatusBadge from './StatusBadge';
import VerifiedBadge from './VerifiedBadge';
import './JobCard.css';

const INACTIVE_STATUSES = ['closed', 'hidden', 'paused'];

const deadlineText = (days) => {
  if (days === null) return '';
  if (days < 0) return vi.job.expired;
  if (days === 0) return vi.job.lastDay;
  return vi.job.daysLeft(days);
};

/**
 * Thẻ tin tuyển dụng.
 * Thứ tự thông tin: tiêu đề → lương → quận, tỉnh → khung giờ → NTD + xác minh → hạn còn lại.
 *
 * @param {object} props
 * @param {{
 *   id: number|string, slug: string, title: string,
 *   salaryMin?: number|null, salaryMax?: number|null,
 *   salaryUnit: 'hour'|'shift'|'day'|'week'|'month'|'task',
 *   district?: string, province?: string, scheduleSummary?: string,
 *   employerName: string, employerVerifiedAt?: string|null,
 *   deadline?: string|null, status: string
 * }} props.job
 * @param {number|null} [props.matchScore]  undefined = không hiện; null = "Chưa đủ dữ liệu"
 * @param {boolean} [props.saved=false]
 * @param {boolean} [props.applied=false]
 * @param {(job: object) => void} [props.onToggleSave]  Bỏ trống = ẩn nút lưu
 * @param {React.ReactNode} [props.footer]  Nội dung thêm ở cuối thẻ (nút bấm được, nằm trên stretched-link)
 */
export default function JobCard({ job, matchScore, saved = false, applied = false, onToggleSave, footer }) {
  const days = daysUntil(job.deadline);
  const expired = days !== null && days < 0;
  const inactive = expired || INACTIVE_STATUSES.includes(job.status);
  const location = [job.district, job.province].filter(Boolean).join(', ');

  return (
    <article className={`card h-100 job-card ${inactive ? 'opacity-50' : ''}`}>
      <div className="card-body d-flex flex-column gap-2">
        <div className="d-flex align-items-start gap-2">
          <div className="d-flex flex-wrap gap-1 flex-grow-1 job-card-above">
            {INACTIVE_STATUSES.includes(job.status) && <StatusBadge domain="job" status={job.status} />}
            {expired && !INACTIVE_STATUSES.includes(job.status) && (
              <span className="badge rounded-pill badge-soft badge-soft-neutral">
                <i className="bi bi-clock-history" aria-hidden="true" />
                {vi.job.expired}
              </span>
            )}
            {applied && <StatusBadge domain="application" status="applied" />}
            {typeof matchScore === 'number' && (
              <span className="badge rounded-pill badge-soft badge-soft-success">
                <i className="bi bi-stars" aria-hidden="true" />
                {vi.job.match(Math.round(matchScore))}
              </span>
            )}
            {matchScore === null && (
              <span className="badge rounded-pill badge-soft badge-soft-neutral">
                <i className="bi bi-question-circle" aria-hidden="true" />
                {vi.job.matchUnknown}
              </span>
            )}
          </div>
          {onToggleSave && (
            <button
              type="button"
              className="btn btn-link icon-btn job-card-save job-card-above"
              aria-pressed={saved}
              aria-label={saved ? vi.saveJob.unsave : vi.saveJob.save}
              onClick={() => onToggleSave(job)}
            >
              <i className={`bi ${saved ? 'bi-heart-fill text-danger' : 'bi-heart'} fs-5`} aria-hidden="true" />
            </button>
          )}
        </div>

        <h3 className="h6 fw-semibold mb-0 job-card-title">
          <Link to={`/viec-lam/${job.slug}-${job.id}`} className="stretched-link">
            {job.title}
          </Link>
        </h3>

        <div className="job-card-salary">
          <i className="bi bi-cash-coin me-2" aria-hidden="true" />
          {formatSalary(job.salaryMin, job.salaryMax, job.salaryUnit)}
        </div>

        {location && (
          <div className="job-card-meta">
            <i className="bi bi-geo-alt" aria-hidden="true" />
            <span>{location}</span>
          </div>
        )}

        {job.scheduleSummary && (
          <div className="job-card-meta">
            <i className="bi bi-clock" aria-hidden="true" />
            <span>{job.scheduleSummary}</span>
          </div>
        )}

        <div className="job-card-meta align-items-center flex-wrap">
          <i className="bi bi-building" aria-hidden="true" />
          <span className="text-body">{job.employerName}</span>
          <VerifiedBadge verifiedAt={job.employerVerifiedAt} className="job-card-above" />
        </div>

        {days !== null && (
          <div
            className={`mt-auto pt-2 border-top small fw-medium ${
              !expired && days <= 3 ? 'text-warning-emphasis' : 'text-body-secondary'
            }`}
          >
            <i className="bi bi-hourglass-split me-1" aria-hidden="true" />
            {deadlineText(days)}
          </div>
        )}
        {footer && <div className="job-card-above">{footer}</div>}
      </div>
    </article>
  );
}

/** Khung chờ cùng kích thước với JobCard (placeholder-glow của Bootstrap). */
function JobCardSkeleton() {
  return (
    <div className="card h-100 job-card" aria-busy="true">
      <span className="visually-hidden" role="status">
        {vi.job.loading}
      </span>
      <div className="card-body d-flex flex-column gap-2 placeholder-glow" aria-hidden="true">
        <span className="placeholder col-3 rounded-pill" />
        <span className="placeholder col-9 placeholder-lg" />
        <span className="placeholder col-6" />
        <span className="placeholder col-7" />
        <span className="placeholder col-5" />
        <span className="placeholder col-8" />
        <span className="placeholder col-4 mt-auto" />
      </div>
    </div>
  );
}

JobCard.Skeleton = JobCardSkeleton;
