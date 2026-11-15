import vi from '../../i18n/vi';
import { formatDate, formatDateTime } from '../../utils/format';
import { jobSalaryText } from '../../utils/jobFormat';
import StatusBadge from '../common/StatusBadge';

const MODE_ICON = { offline: 'bi-geo-alt', online: 'bi-camera-video', phone: 'bi-telephone' };

/**
 * Thông tin một buổi phỏng vấn (dùng chung NTD / sinh viên).
 * @param {{ interview: object, audience: 'student'|'employer', children?: React.ReactNode }} props  children = nút thao tác
 */
export function InterviewSummary({ interview: i, audience, children }) {
  const pending = i.rescheduleRequests?.find((r) => r.status === 'pending');
  return (
    <div className="border rounded-3 p-3">
      <div className="d-flex flex-wrap justify-content-between gap-2 mb-1">
        <div className="fw-semibold">
          <i className="bi bi-calendar-event me-2 text-primary" aria-hidden="true" />
          {formatDateTime(i.scheduledAt)} · {vi.recruit.interviewForm.minutes(i.durationMinutes)}
        </div>
        <StatusBadge domain="interview" status={i.status} audience={audience} />
      </div>
      <div className="small">
        <i className={`bi ${MODE_ICON[i.mode]} me-1`} aria-hidden="true" />
        {vi.recruit.modes[i.mode]}
        {i.location && ` · ${i.location}`}
        {i.meetingUrl && (
          <>
            {' · '}
            <a href={i.meetingUrl} target="_blank" rel="noreferrer">
              {vi.recruit.interviews.joinLink}
            </a>
          </>
        )}
      </div>
      {i.note && <div className="small text-body-secondary mt-1" style={{ whiteSpace: 'pre-line' }}>{i.note}</div>}
      {pending && (
        <div className="alert alert-warning small py-2 mt-2 mb-0">
          <div className="fw-semibold">{vi.recruit.interviews.proposed(formatDateTime(pending.proposedAt))}</div>
          {pending.reason && (
            <div>
              {vi.recruit.interviews.reason}: {pending.reason}
            </div>
          )}
        </div>
      )}
      {children && <div className="d-flex flex-wrap gap-2 mt-2">{children}</div>}
    </div>
  );
}

/**
 * Thông tin một đề nghị nhận việc.
 * @param {{ offer: object, audience: 'student'|'employer', children?: React.ReactNode }} props
 */
export function OfferSummary({ offer: o, audience, children }) {
  const t = vi.recruit.offers;
  return (
    <div className="border rounded-3 p-3">
      <div className="d-flex flex-wrap justify-content-between gap-2 mb-1">
        <div className="fw-semibold">
          <i className="bi bi-envelope-paper me-2 text-success" aria-hidden="true" />
          {t.startDate}: {formatDate(o.startDate)}
        </div>
        <StatusBadge domain="offer" status={o.status} audience={audience} />
      </div>
      <div className="small">
        {t.salary}: {jobSalaryText({ salaryType: o.salaryType, salaryMin: o.offeredSalary, salaryMax: null })}
        {o.status === 'pending' && ` · ${t.expiresAt}: ${formatDateTime(o.expiresAt)}`}
      </div>
      {o.workSchedule && <div className="small">{o.workSchedule}</div>}
      {o.message && <div className="small text-body-secondary mt-1" style={{ whiteSpace: 'pre-line' }}>{o.message}</div>}
      {o.responseNote && (
        <div className="small mt-1">
          <span className="text-body-secondary">{t.response}:</span> {o.responseNote}
        </div>
      )}
      {children && <div className="d-flex flex-wrap gap-2 mt-2">{children}</div>}
    </div>
  );
}
