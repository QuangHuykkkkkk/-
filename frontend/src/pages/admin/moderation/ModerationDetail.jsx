import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import StatusBadge from '../../../components/common/StatusBadge';
import VerifiedBadge from '../../../components/common/VerifiedBadge';
import JobDetailView from '../../../components/jobs/JobDetailView';
import vi from '../../../i18n/vi';
import { formatDate, formatDateTime, formatSalary } from '../../../utils/format';
import JobDiffView from './JobDiffView';
import { flagText } from './moderationConfig';

const t = vi.moderation;

const HISTORY_ICONS = {
  submit: 'bi-send',
  submit_revision: 'bi-pencil-square',
  approve: 'bi-check-circle text-success',
  request_changes: 'bi-exclamation-triangle text-warning',
  reject: 'bi-x-circle text-danger',
  hide: 'bi-eye-slash text-danger',
  unhide: 'bi-eye text-success',
  withdraw: 'bi-arrow-counterclockwise',
  lock_hide: 'bi-lock text-danger',
  unlock_resubmit: 'bi-unlock',
};

/**
 * Nội dung một tin trong hàng đợi kiểm duyệt: cảnh báo tự động, nội dung (bản sửa: chỉ phần thay đổi / toàn bộ),
 * thẻ nhà tuyển dụng và lịch sử kiểm duyệt.
 * @param {object} props
 * @param {object} props.detail  Kết quả GET /admin/moderation/jobs/:id
 */
export default function ModerationDetail({ detail }) {
  const viewId = useId();
  const [view, setView] = useState('changes');
  const { revision, flags, employerSummary: summary } = detail;
  const keywords = flags.find((f) => f.code === 'sensitive_keywords')?.keywords ?? [];
  const content = revision?.data ?? detail.job;
  const isEdit = revision?.kind === 'edit';

  return (
    <div className="d-grid gap-3">
      <section className="card">
        <div className="card-body">
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
            <StatusBadge domain="job" status={detail.status} audience="admin" size="md" />
            {revision && (
              <span className="badge rounded-pill badge-soft badge-soft-info">
                {t.revisionKind[revision.kind]} · {formatDateTime(revision.submittedAt)}
              </span>
            )}
          </div>

          <h2 className="h6 fw-bold mt-3">
            <i className="bi bi-robot me-1" aria-hidden="true" />
            {t.flagsTitle}
          </h2>
          {flags.length ? (
            <div className="d-grid gap-2">
              {flags.map((flag) => (
                <div key={flag.code} className="alert alert-warning py-2 mb-0 small" role="note">
                  <i className="bi bi-flag-fill me-2" aria-hidden="true" />
                  {flagText(flag, formatSalary)}
                </div>
              ))}
            </div>
          ) : (
            <p className="small text-body-secondary mb-0">{t.noFlags}</p>
          )}

          {detail.lastModeration && !revision && (
            <p className="small mt-3 mb-0">
              <span className="text-body-secondary">{t.lastDecision}:</span> {t.historyActions[detail.lastModeration.action]}
              {detail.lastModeration.reason && <> — {detail.lastModeration.reason}</>} ({formatDate(detail.lastModeration.at)})
            </p>
          )}
        </div>
      </section>

      <section className="card">
        {isEdit && (
          <div className="card-header bg-body d-flex flex-wrap align-items-center gap-2">
            <span id={viewId} className="small text-body-secondary me-auto">
              {t.viewMode}
            </span>
            <div className="btn-group btn-group-sm" role="group" aria-labelledby={viewId}>
              <button
                type="button"
                className={`btn ${view === 'changes' ? 'btn-primary' : 'btn-outline-primary'}`}
                aria-pressed={view === 'changes'}
                onClick={() => setView('changes')}
              >
                {t.viewChanges} ({revision.changedFields.length})
              </button>
              <button
                type="button"
                className={`btn ${view === 'full' ? 'btn-primary' : 'btn-outline-primary'}`}
                aria-pressed={view === 'full'}
                onClick={() => setView('full')}
              >
                {t.viewFull}
              </button>
            </div>
          </div>
        )}
        <div className="card-body">
          {isEdit && view === 'changes' ? (
            <>
              <h2 className="h5 mb-3">{content.title}</h2>
              <JobDiffView before={detail.previousApproved} after={revision.data} changed={revision.changedFields} highlight={keywords} />
            </>
          ) : (
            <JobDetailView job={content} employer={detail.employer} highlight={keywords} mode="moderation" />
          )}
        </div>
      </section>

      <section className="card" aria-labelledby={`${viewId}-employer`}>
        <div className="card-body">
          <h2 id={`${viewId}-employer`} className="h6 fw-bold">
            {t.employerCard}
          </h2>
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
            <span className="fw-semibold">{summary.name}</span>
            <VerifiedBadge verifiedAt={summary.verifiedAt} />
          </div>
          <ul className="list-unstyled small mb-2 d-grid gap-1">
            {summary.joinedAt && <li>{t.joined(formatDate(summary.joinedAt))}</li>}
            <li>{t.jobsPosted(summary.jobsPosted)}</li>
            <li className={summary.jobsRejectedOrHidden ? 'text-danger' : undefined}>{t.jobsBad(summary.jobsRejectedOrHidden)}</li>
            {summary.reportCount > 0 && <li className="text-danger">{t.flags.employer_has_reports(summary.reportCount)}</li>}
          </ul>
          <Link to={`/nha-tuyen-dung/${summary.id}`} className="small">
            {t.openProfile}
            <i className="bi bi-arrow-right ms-1" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="card" aria-labelledby={`${viewId}-history`}>
        <div className="card-body">
          <h2 id={`${viewId}-history`} className="h6 fw-bold">
            {t.history}
          </h2>
          {detail.history.length ? (
            <ol className="list-unstyled mb-0 moderation-timeline">
              {detail.history.map((entry, i) => (
                <li key={`${entry.at}-${i}`} className="d-flex gap-2 pb-2">
                  <i className={`bi ${HISTORY_ICONS[entry.action] ?? 'bi-dot'}`} aria-hidden="true" />
                  <div className="small">
                    <span className="fw-medium">{t.historyActions[entry.action] ?? entry.action}</span>
                    <span className="text-body-secondary">
                      {' '}
                      · {entry.actor} · {formatDateTime(entry.at)}
                    </span>
                    {entry.reason && <div>{entry.reason}</div>}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="small text-body-secondary mb-0">{t.noHistory}</p>
          )}
        </div>
      </section>
    </div>
  );
}
