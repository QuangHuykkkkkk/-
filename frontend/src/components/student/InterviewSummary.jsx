import vi from '../../i18n/vi';
import { formatDateTime } from '../../utils/format';

const t = vi.applicationDetail.interview;

/**
 * Tóm tắt lịch phỏng vấn (Đợt 2 là khối giữ chỗ; Đợt 3 thay bằng màn lịch phỏng vấn đầy đủ).
 * @param {{ interview: { scheduledAt, durationMinutes, mode, location, meetingUrl } | null }} props
 */
export default function InterviewSummary({ interview }) {
  if (!interview) return null;
  return (
    <div className="border rounded-3 p-3 bg-body-tertiary">
      <div className="fw-semibold mb-2">
        <i className="bi bi-calendar-event me-2 text-primary" aria-hidden="true" />
        {t.title}
      </div>
      <dl className="row small mb-2">
        <dt className="col-sm-4 fw-normal text-body-secondary">{t.when}</dt>
        <dd className="col-sm-8 fw-semibold">
          {formatDateTime(interview.scheduledAt)}
          {interview.durationMinutes ? ` · ${t.duration(interview.durationMinutes)}` : ''}
        </dd>
        {interview.mode && (
          <>
            <dt className="col-sm-4 fw-normal text-body-secondary">{vi.applicationDetail.interview.where}</dt>
            <dd className="col-sm-8">
              {t.mode[interview.mode] ?? interview.mode}
              {interview.location && ` — ${interview.location}`}
            </dd>
          </>
        )}
      </dl>
      <button type="button" className="btn btn-sm btn-outline-primary" disabled aria-describedby="interview-soon">
        {t.viewDetail}
      </button>
      <div id="interview-soon" className="small text-body-secondary mt-1">
        {t.soon}
      </div>
    </div>
  );
}
