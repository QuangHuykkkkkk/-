import { Link } from 'react-router-dom';
import vi from '../../i18n/vi';
import { formatDate, formatDateTime, getInitials, timeAgo } from '../../utils/format';
import MoreMenu from '../common/MoreMenu';
import StatusBadge from '../common/StatusBadge';
import VerifiedBadge from '../common/VerifiedBadge';
import ReportButton from '../reports/ReportButton';
import { ProgressDots } from './ApplicationProgress';
import '../../pages/student/Student.css';

const t = vi.applications;

/**
 * Thẻ đơn ứng tuyển (Đợt 2) — dùng ở /sinh-vien/don-ung-tuyen và "Đơn đang xử lý" ở Trang của tôi.
 * @param {{ item: object, headingLevel?: 'h2'|'h3' }} props  item: phần tử items của GET /student/applications
 */
export default function ApplicationCard({ item, headingLevel = 'h2' }) {
  const Heading = headingLevel;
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
          <Heading className="h6 fw-bold mb-1">
            <Link to={`/sinh-vien/don-ung-tuyen/${item.id}`} className="stretched-link text-decoration-none text-body">
              {item.job.title}
            </Link>
          </Heading>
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
        <MoreMenu label={vi.reports.moreActions(item.job.title)} className="z-2">
          <ReportButton
            target={{ type: 'job_post', id: item.job.id, title: item.job.title, employerName: item.employer.name }}
            employerId={item.employer.id}
            label={vi.reports.report}
            className="dropdown-item"
          />
        </MoreMenu>
      </div>
    </article>
  );
}
