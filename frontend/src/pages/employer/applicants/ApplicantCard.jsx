import { Link } from 'react-router-dom';
import vi from '../../../i18n/vi';
import { formatDateTime, getInitials, timeAgo } from '../../../utils/format';
import ApplicantActions from './ApplicantActions';

const t = vi.applicants;

export function ApplicantAvatar({ url, name, size = 40 }) {
  return url ? (
    <img src={url} alt="" className="applicant-avatar" style={{ width: size, height: size }} />
  ) : (
    <span className="applicant-avatar" style={{ width: size, height: size }} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}

/** Thanh nhỏ "Khớp 3/4 khung giờ" */
export function ScheduleMatch({ overlap }) {
  if (!overlap?.total) return <span className="small text-body-secondary">{t.noSchedule}</span>;
  const pct = Math.round((overlap.matched / overlap.total) * 100);
  const tone = pct >= 75 ? 'bg-success' : pct > 0 ? 'bg-warning' : 'bg-secondary';
  return (
    <div className="small">
      <div>{t.matchSchedule(overlap.matched, overlap.total)}</div>
      <div className="progress mt-1" style={{ height: 4 }} role="presentation">
        <div className={`progress-bar ${tone}`} style={{ width: `${Math.max(pct, 4)}%` }} />
      </div>
    </div>
  );
}

/** Tối đa 3 kỹ năng: kỹ năng khớp với tin tô đậm, đứng trước */
export function SkillChips({ matched = [], other = [], max = 3 }) {
  const list = [...matched.map((s) => ({ ...s, hit: true })), ...other.map((s) => ({ ...s, hit: false }))].slice(0, max);
  if (!list.length) return null;
  return (
    <div className="d-flex flex-wrap gap-1">
      {list.map((s) => (
        <span key={s.id} className={`badge rounded-pill ${s.hit ? 'text-bg-primary fw-bold' : 'badge-soft badge-soft-neutral fw-normal'}`}>
          {s.name}
          {s.hit && <span className="visually-hidden"> (khớp với tin)</span>}
        </span>
      ))}
    </div>
  );
}

/** Các biểu tượng trạng thái phụ: chưa mở, lịch PV sắp tới, xin đổi giờ */
export function ApplicantFlags({ item }) {
  return (
    <>
      {item.unseen && item.group !== 'closed' && (
        <span className="d-inline-flex align-items-center gap-1 small text-success-emphasis fw-semibold" title={t.unseenLabel}>
          <span className="unseen-dot" aria-hidden="true" />
          {t.unseen}
          <span className="visually-hidden">: {t.unseenLabel}</span>
        </span>
      )}
      {item.nextInterviewAt && (
        <i className="bi bi-calendar-event text-primary" role="img" aria-label={t.upcomingInterview(formatDateTime(item.nextInterviewAt))} title={t.upcomingInterview(formatDateTime(item.nextInterviewAt))} />
      )}
      {item.hasRescheduleRequest && (
        <i className="bi bi-exclamation-triangle-fill text-warning" role="img" aria-label={t.rescheduleRequested} title={t.rescheduleRequested} />
      )}
    </>
  );
}

/**
 * Thẻ ứng viên (bảng cột / danh sách trên điện thoại).
 * @param {object} props
 * @param {object} props.item     Phần tử items của GET /employer/jobs/:id/applications
 * @param {string} props.to       Đường dẫn chi tiết
 * @param {object} props.state    location.state truyền sang chi tiết (bộ lọc đang xem)
 * @param {object} props.handlers { review, reject, schedule_interview } — mỗi hàm nhận (item, name)
 * @param {boolean} [props.busy]
 */
export default function ApplicantCard({ item, to, state, handlers, busy }) {
  const name = item.student.name;
  return (
    <article className="card applicant-card">
      <div className="card-body p-3">
        <div className="d-flex gap-2 align-items-center">
          <ApplicantAvatar url={item.student.avatarUrl} name={name} size={36} />
          <div className="min-w-0 flex-grow-1">
            <h3 className="h6 fw-bold mb-0 text-break">
              <Link to={to} state={state} className="stretched-link text-body text-decoration-none">
                {name}
              </Link>
            </h3>
            <div className="small text-body-secondary text-truncate" title={[item.student.school, item.student.major].filter(Boolean).join(' – ')}>
              {[item.student.school, item.student.major].filter(Boolean).join(' – ')}
            </div>
          </div>
        </div>
        {(item.unseen || item.nextInterviewAt || item.hasRescheduleRequest) && (
          <div className="d-flex flex-wrap align-items-center gap-2 mt-1">
            <ApplicantFlags item={item} />
          </div>
        )}
        <div className="mt-2">
          <SkillChips matched={item.matchedSkills} other={item.otherSkills} />
        </div>
        <div className="mt-2">
          <ScheduleMatch overlap={item.scheduleOverlap} />
        </div>
        <div className="d-flex flex-wrap align-items-baseline column-gap-2 small mt-2">
          <span className="text-body-secondary me-auto" title={formatDateTime(item.appliedAt)}>
            {t.appliedAgo(timeAgo(item.appliedAt))}
          </span>
          <span className="text-nowrap">
            <span className="text-body-secondary">{t.score} </span>
            <strong>{item.matchScore ?? t.scoreNone}</strong>
          </span>
        </div>
        <div className="applicant-card-actions mt-2" aria-label={t.actionsFor(name)} role="group">
          <ApplicantActions
            application={item}
            compact
            busy={busy}
            handlers={Object.fromEntries(Object.entries(handlers).map(([key, fn]) => [key, () => fn(item, name)]))}
          />
        </div>
      </div>
    </article>
  );
}
