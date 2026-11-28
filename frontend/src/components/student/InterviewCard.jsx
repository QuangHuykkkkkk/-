import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { confirmInterview } from '../../api/interviewsApi';
import useNow from '../../hooks/useNow';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { formatTime, formatTimeRange, formatWeekdayDate, vnDateKey } from '../../utils/format';
import { downloadIcs } from '../../utils/ics';
import StatusBadge from '../common/StatusBadge';
import VerifiedBadge from '../common/VerifiedBadge';

const t = vi.studentInterviews;
const DAY_MS = 86_400_000;

/** Số ngày lịch (theo giờ VN) từ hôm nay tới ngày phỏng vấn */
const calendarDaysUntil = (value, now) => Math.round((Date.parse(`${vnDateKey(value)}T00:00:00Z`) - Date.parse(`${vnDateKey(now)}T00:00:00Z`)) / DAY_MS);

/**
 * Thẻ lịch phỏng vấn phía sinh viên (trang Lịch phỏng vấn; dạng rút gọn trong Chi tiết đơn).
 * @param {object} props
 * @param {object} props.interview   Phần tử của GET /student/interviews (hoặc detail.interview)
 * @param {{ id, slug, title }} [props.job]          Mặc định interview.job
 * @param {{ name, verifiedAt }} [props.employer]    Mặc định interview.employer
 * @param {boolean} [props.compact=false]
 * @param {() => void} props.onChanged              Tải lại sau khi xác nhận / đổi giờ / lịch vừa đổi
 * @param {(interview) => void} props.onReschedule  Mở modal xin đổi giờ
 */
export default function InterviewCard({ interview: iv, job = iv.job, employer = iv.employer, compact = false, onChanged, onReschedule }) {
  const toast = useToast();
  const now = useNow(30_000);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const cancelled = iv.status === 'cancelled';
  const ended = new Date(iv.endsAt) <= now || ['completed', 'no_show'].includes(iv.status);
  const actions = iv.allowedActions ?? [];
  const days = calendarDaysUntil(iv.startsAt, now);
  const joinOpen = iv.joinWindow && now >= new Date(iv.joinWindow.opensAt) && now <= new Date(iv.joinWindow.closesAt);

  const confirm = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await confirmInterview(iv.id);
      toast.success(t.confirmed);
      onChanged?.();
    } catch (err) {
      toast.error(err?.code === 'INTERVIEW_NOT_EDITABLE' ? t.changedReload : err?.message || vi.errors.generic);
      onChanged?.();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const addToCalendar = () =>
    downloadIcs(
      {
        uid: `interview-${iv.id}-v${iv.version}@vieclamsv`,
        title: t.icsTitle(job?.title ?? '', employer?.name ?? ''),
        start: iv.startsAt,
        end: iv.endsAt,
        location: iv.mode === 'online' ? iv.meetingUrl : iv.locationAddress,
        description: t.icsDescription(iv.roundNo, iv.noteToCandidate),
        url: iv.mode === 'online' ? iv.meetingUrl : undefined,
      },
      `phong-van-${iv.id}.ics`,
    );

  const HeadingTag = compact ? 'h3' : 'h2';
  return (
    <article className={`card interview-card ${cancelled ? 'is-cancelled' : ''} ${compact ? 'is-compact' : ''}`}>
      <div className={`card-body ${compact ? 'p-3' : ''}`}>
        <div className="d-flex flex-wrap align-items-start gap-2 mb-2">
          <div className="me-auto min-w-0">
            <HeadingTag className={`${compact ? 'h6' : 'h5'} fw-bold mb-0`}>
              <span className={cancelled ? 'text-decoration-line-through' : undefined}>
                {formatWeekdayDate(iv.startsAt)} · {formatTime(iv.startsAt)}–{formatTime(iv.endsAt)}
              </span>
            </HeadingTag>
            {iv.changed && iv.previous && !cancelled && (
              <div className="small mt-1">
                <span className="badge rounded-pill badge-soft badge-soft-warning me-2">
                  <i className="bi bi-arrow-repeat me-1" aria-hidden="true" />
                  {t.changed}
                </span>
                <span className="text-body-secondary">
                  {t.oldTime}: <del>{formatTimeRange(iv.previous.startsAt, iv.previous.endsAt)}</del>
                </span>
              </div>
            )}
            {!cancelled && !ended && <div className="small fw-semibold text-primary mt-1">{t.daysLeft(days)}</div>}
          </div>
          <StatusBadge domain="interview" status={iv.status} audience="student" size={compact ? 'sm' : 'md'} />
        </div>

        {!compact && job && (
          <div className="mb-2">
            <Link to={`/viec-lam/${job.slug}-${job.id}`} className="fw-semibold text-decoration-none">
              {job.title}
            </Link>
            <div className="small text-body-secondary d-flex flex-wrap align-items-center gap-1">
              {employer?.name}
              {employer && <VerifiedBadge verifiedAt={employer.verifiedAt} />}
              <span aria-hidden="true">·</span>
              {t.round(iv.roundNo)}
            </div>
          </div>
        )}
        {compact && <div className="small text-body-secondary mb-2">{t.round(iv.roundNo)}</div>}

        <div className="small mb-2 d-flex flex-wrap align-items-center gap-2">
          {iv.mode === 'online' ? (
            <>
              <span>
                <i className="bi bi-camera-video me-1" aria-hidden="true" />
                {t.online}
              </span>
              {!cancelled && !ended && (
                <>
                  {joinOpen ? (
                    <a className="btn btn-sm btn-success" href={iv.meetingUrl} target="_blank" rel="noopener noreferrer">
                      <i className="bi bi-box-arrow-up-right me-1" aria-hidden="true" />
                      {t.join}
                    </a>
                  ) : (
                    <button type="button" className="btn btn-sm btn-outline-success" disabled aria-describedby={`join-hint-${iv.id}`}>
                      {t.join}
                    </button>
                  )}
                  {!joinOpen && (
                    <span id={`join-hint-${iv.id}`} className="text-body-secondary w-100">
                      {t.joinHint}
                    </span>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              <span className="text-break">
                <i className="bi bi-geo-alt me-1" aria-hidden="true" />
                {t.onsite}
                {iv.locationAddress ? ` · ${iv.locationAddress}` : ''}
              </span>
              {iv.mapUrl && !cancelled && (
                <a className="btn btn-sm btn-outline-primary" href={iv.mapUrl} target="_blank" rel="noopener noreferrer">
                  <i className="bi bi-signpost-split me-1" aria-hidden="true" />
                  {t.directions}
                </a>
              )}
            </>
          )}
        </div>

        {iv.noteToCandidate && (
          <div className="small border-start border-3 ps-2 mb-2">
            <span className="text-body-secondary">{t.noteFromEmployer}: </span>
            {iv.noteToCandidate}
          </div>
        )}

        {cancelled && iv.cancelReason && (
          <div className="small text-danger-emphasis mb-2">
            <span className="fw-semibold">{t.cancelReason}: </span>
            {iv.cancelReason}
          </div>
        )}

        {iv.pendingReschedule && (
          <div className="alert alert-warning small py-2 mb-2">
            <div className="fw-semibold">
              <i className="bi bi-hourglass-split me-1" aria-hidden="true" />
              {t.pending}
            </div>
            <div className="mt-1">{t.yourProposal}:</div>
            <ul className="mb-0 ps-3">
              {iv.pendingReschedule.proposedSlots.map((s) => (
                <li key={s.startsAt}>{formatTimeRange(s.startsAt, s.endsAt ?? s.startsAt)}</li>
              ))}
            </ul>
          </div>
        )}

        {(actions.length > 0 || iv.pendingReschedule) && (
          <div className="d-flex flex-wrap gap-2">
            {actions.includes('confirm') && (
              <button type="button" className="btn btn-primary btn-sm" onClick={confirm} disabled={busy}>
                {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
                <i className="bi bi-check2 me-1" aria-hidden="true" />
                {t.confirm}
              </button>
            )}
            {actions.includes('request_reschedule') && (
              <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => onReschedule?.(iv)} disabled={busy}>
                <i className="bi bi-calendar2-week me-1" aria-hidden="true" />
                {t.reschedule}
              </button>
            )}
            {iv.pendingReschedule && !actions.includes('request_reschedule') && (
              <button type="button" className="btn btn-outline-secondary btn-sm" disabled>
                {t.pending}
              </button>
            )}
            {actions.includes('add_to_calendar') && (
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={addToCalendar}>
                <i className="bi bi-calendar-plus me-1" aria-hidden="true" />
                {t.addToCalendar}
              </button>
            )}
          </div>
        )}

        {!compact && (
          <div className="mt-2">
            <Link to={`/sinh-vien/don-ung-tuyen/${iv.applicationId}`} className="small">
              {t.viewApplication}
            </Link>
          </div>
        )}
      </div>
    </article>
  );
}
