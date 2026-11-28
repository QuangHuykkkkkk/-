import useTooltip from '../../../hooks/useTooltip';
import vi from '../../../i18n/vi';

const t = vi.applicants;

/** Hành động chưa có màn hình — hiện theo allowedActions nhưng tạm khoá (hiện đã làm đủ) */
const LATER = [];
/** Nút chính theo trạng thái (theo đặc tả); các nút khác là phụ */
const PRIMARY = { applied: 'review', reviewing: 'schedule_interview', interviewing: 'send_offer', offered: 'view_offer' };
const ORDER = ['review', 'schedule_interview', 'send_offer', 'view_offer', 'revise_offer', 'revoke_offer', 'reject'];

function LaterButton({ className, children }) {
  const ref = useTooltip(t.comingSoon);
  return (
    <span ref={ref} tabIndex={0} className="d-inline-block" aria-label={`${children}: ${t.comingSoon}`}>
      <button type="button" className={className} disabled style={{ pointerEvents: 'none' }}>
        {children}
      </button>
    </span>
  );
}

const labelOf = (action, status, compact) => {
  if (action === 'review') return compact ? t.actions.reviewShort : t.actions.review;
  if (action === 'schedule_interview') {
    if (status === 'interviewing') return t.actions.schedule_interview_more;
    return compact ? t.actions.schedule_interview_short : t.actions.schedule_interview;
  }
  return t.actions[action];
};

/**
 * Nút hành động của một đơn — CHỈ các nút có trong allowedActions do API trả về.
 * @param {object} props
 * @param {{ status: string, allowedActions: string[] }} props.application
 * @param {{ review?, reject?, schedule_interview?, send_offer?, view_offer?, revise_offer?, revoke_offer? }} props.handlers  Hàm () => void
 * @param {boolean} [props.compact=false]  Thẻ ứng viên: nút nhỏ, nhãn ngắn
 * @param {boolean} [props.block=false]    Thanh xử lý: nút giãn hết chiều ngang
 * @param {boolean} [props.busy=false]
 */
export default function ApplicantActions({ application, handlers, compact = false, block = false, busy = false }) {
  const actions = ORDER.filter((a) => application.allowedActions?.includes(a));
  if (!actions.length) return null;
  const primary = PRIMARY[application.status];
  const size = compact ? 'btn-sm' : '';

  return (
    <div className={block ? 'd-grid gap-2' : 'd-flex flex-wrap gap-1'}>
      {actions.map((action) => {
        const tone =
          action === 'reject' ? 'btn-outline-danger' : action === primary ? 'btn-primary' : 'btn-outline-primary';
        const className = `btn ${size} ${tone} ${block ? 'w-100' : ''}`;
        const label = labelOf(action, application.status, compact);
        if (LATER.includes(action) || !handlers[action]) {
          return (
            <LaterButton key={action} className={className}>
              {label}
            </LaterButton>
          );
        }
        return (
          <button key={action} type="button" className={className} onClick={handlers[action]} disabled={busy}>
            {action === 'reject' && <i className="bi bi-x-lg me-1" aria-hidden="true" />}
            {action === 'schedule_interview' && !compact && <i className="bi bi-calendar-plus me-1" aria-hidden="true" />}
            {label}
          </button>
        );
      })}
    </div>
  );
}
