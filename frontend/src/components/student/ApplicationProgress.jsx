import { Fragment } from 'react';
import vi from '../../i18n/vi';
import { getStatusMeta } from '../../utils/status';

const t = vi.applications;
const d = vi.applicationDetail;
const STEPS = ['applied', 'reviewing', 'interviewing', 'offered', 'hired'];

/**
 * Thanh tiến trình mini 5 chấm (thẻ đơn). Đơn đã kết thúc: chấm chuyển xám.
 * @param {{ progress: { reachedIndex, ended, endStatus, skippedInterview } }} props
 */
export function ProgressDots({ progress }) {
  const { reachedIndex, ended, endStatus } = progress;
  const label = ended
    ? t.progressEnded(getStatusMeta('application', endStatus, 'student').label)
    : t.progressLabel(t.steps[STEPS[reachedIndex]], reachedIndex + 1);
  return (
    <div className={`app-dots ${ended ? 'is-ended' : ''}`} role="img" aria-label={label}>
      {STEPS.map((step, i) => (
        <Fragment key={step}>
          {i > 0 && <span className={`bar ${i <= reachedIndex ? 'is-on' : ''}`} />}
          <span className={`dot ${i <= reachedIndex ? 'is-on' : ''}`} />
        </Fragment>
      ))}
    </div>
  );
}

/**
 * Thanh tiến trình 5 bước của chi tiết đơn: ngang (≥ 576px), dọc trên điện thoại.
 * Bước đã qua: tick xanh; hiện tại: màu thương hiệu; sau: xám.
 * Kết thúc nhánh phụ: dừng ở bước cuối đã đạt + nhãn kết thúc. Bỏ qua phỏng vấn: bước Phỏng vấn mờ, chữ "Bỏ qua".
 */
export function ProgressTracker({ progress }) {
  const { reachedIndex, ended, endStatus, skippedInterview } = progress;
  const endMeta = ended ? getStatusMeta('application', endStatus, 'student') : null;
  const hired = !ended && reachedIndex === 4;

  return (
    <div>
      <ol className={`app-tracker ${ended ? 'is-ended' : ''}`} aria-label={d.progressLabel}>
        {STEPS.map((step, i) => {
          const skipped = skippedInterview && step === 'interviewing';
          let state = 'todo';
          if (skipped) state = 'skipped';
          else if (i < reachedIndex || (hired && i === reachedIndex)) state = 'done';
          else if (i === reachedIndex) state = 'current';
          const stateText = { done: d.stepDone, current: d.stepCurrent, todo: d.stepTodo, skipped: d.skipped }[state];
          return (
            <li key={step} className={`is-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
              <span className="marker" aria-hidden="true">
                {state === 'done' ? <i className="bi bi-check-lg" /> : i + 1}
              </span>
              <span>
                {t.steps[step]}
                {skipped && <span className="d-block small fw-normal">{d.skipped}</span>}
                <span className="visually-hidden"> ({stateText})</span>
              </span>
            </li>
          );
        })}
      </ol>
      {endMeta && (
        <div className="mt-3">
          <span className={`badge rounded-pill badge-soft badge-soft-${endMeta.tone} badge-md`}>
            <i className={`bi ${endMeta.icon}`} aria-hidden="true" />
            {endMeta.label}
          </span>
        </div>
      )}
    </div>
  );
}
