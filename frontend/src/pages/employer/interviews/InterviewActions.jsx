import vi from '../../../i18n/vi';
import { requestFromInterview, resultTarget } from './interviewShapes';

const t = vi.interviewsPage;

/**
 * Nút thao tác của một lịch phỏng vấn — CHỈ theo allowedActions do API trả về:
 * record_result | respond_reschedule | update | cancel.
 * @param {object} props
 * @param {object} props.interview          Lịch (có allowedActions, pendingReschedule…)
 * @param {string} props.candidateName
 * @param {ReturnType<import('./useInterviewManager').default>} props.manager
 * @param {boolean} [props.block=false]     Nút giãn hết chiều ngang (thanh xử lý)
 */
export default function InterviewActions({ interview, candidateName, manager, block = false }) {
  const actions = interview.allowedActions ?? [];
  if (!actions.length) return null;
  const size = block ? 'btn-sm w-100' : 'btn-sm';
  const recorded = Boolean(interview.result) || interview.status === 'no_show';
  return (
    <div className={block ? 'd-grid gap-1' : 'd-flex flex-wrap gap-1'} role="group" aria-label={t.actionsFor(candidateName)}>
      {actions.includes('record_result') && (
        <button
          type="button"
          className={`btn ${size} ${recorded ? 'btn-outline-primary' : 'btn-primary'}`}
          onClick={() => manager.recordResult(resultTarget(interview, candidateName))}
        >
          <i className="bi bi-clipboard-check me-1" aria-hidden="true" />
          {recorded ? t.editResult : t.recordResult}
        </button>
      )}
      {actions.includes('respond_reschedule') && interview.pendingReschedule && (
        <button type="button" className={`btn ${size} btn-warning`} onClick={() => manager.respond(requestFromInterview(interview, candidateName))}>
          <i className="bi bi-calendar2-week me-1" aria-hidden="true" />
          {t.respond}
        </button>
      )}
      {actions.includes('update') && (
        <button type="button" className={`btn ${size} btn-outline-primary`} onClick={() => manager.edit(interview.id)}>
          <i className="bi bi-pencil me-1" aria-hidden="true" />
          {t.edit}
        </button>
      )}
      {actions.includes('cancel') && (
        <button
          type="button"
          className={`btn ${size} btn-outline-danger`}
          onClick={() => manager.cancel({ id: interview.id, startsAt: interview.startsAt, endsAt: interview.endsAt, candidateName })}
        >
          <i className="bi bi-x-lg me-1" aria-hidden="true" />
          {t.cancel}
        </button>
      )}
    </div>
  );
}
