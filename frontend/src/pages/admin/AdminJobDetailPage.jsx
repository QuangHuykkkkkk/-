import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import * as jobApi from '../../api/jobApi';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import JobDetailView from '../../components/jobs/JobDetailView';
import ModerationPanel from '../../components/jobs/ModerationPanel';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { formatDateTime } from '../../utils/format';
import ApiErrorAlert from '../auth/ApiErrorAlert';
import { RiskBadge } from './verification/verificationUi';

const t = vi.jobs.admin;

/** Thao tác admin theo trạng thái tin */
const ACTIONS = { pending_review: ['approve', 'reject'], open: ['hide'], paused: ['hide'], hidden: ['restore'] };
const NEEDS_REASON = ['reject', 'hide'];

/** Admin: xem chi tiết và kiểm duyệt một tin. */
export default function AdminJobDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [state, setState] = useState({ loading: true, error: null, job: null });
  const [dialog, setDialog] = useState(null);
  useDocumentTitle(state.job?.title ?? t.title);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      setState({ loading: false, error: null, job: await jobApi.adminGetJob(id) });
    } catch (error) {
      setState({ loading: false, error, job: null });
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (reason) => {
    try {
      const job = await jobApi.adminJobAction(id, dialog, reason);
      toast.success(t.done[dialog]);
      setState((prev) => ({ ...prev, job }));
    } catch (error) {
      toast.error(error.message);
      load();
    } finally {
      setDialog(null);
    }
  };

  const breadcrumbs = [{ label: t.back, to: '/admin/kiem-duyet-tin' }, { label: state.job?.title ?? '…' }];
  if (state.loading && !state.job) {
    return (
      <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
        <span className="spinner-border spinner-border-sm" aria-hidden="true" />
        {vi.common.loading}
      </div>
    );
  }
  if (state.error) {
    return (
      <>
        <PageHeader title={t.title} breadcrumbs={breadcrumbs} />
        <ApiErrorAlert error={state.error} onRetry={state.error.status === 404 ? undefined : load} />
      </>
    );
  }

  const job = state.job;
  const actions = ACTIONS[job.status] ?? [];
  const info = (
    <>
      <ModerationPanel job={job} />
      <section className="card mb-4">
        <div className="card-body small">
          <div className="mb-1">
            <span className="text-body-secondary">{t.employerEmail}:</span> {job.employerEmail}
          </div>
          <div className="mb-1">
            <span className="text-body-secondary">{t.employerVerification}:</span>{' '}
            <StatusBadge domain="verification" status={job.employerVerificationStatus === 'unverified' ? 'not_submitted' : job.employerVerificationStatus} audience="admin" />
          </div>
          {job.reviewedBy && (
            <div>
              <span className="text-body-secondary">{t.reviewedBy}:</span> {job.reviewedBy.fullName || job.reviewedBy.email} ·{' '}
              {formatDateTime(job.reviewedAt)}
            </div>
          )}
        </div>
      </section>
    </>
  );

  return (
    <>
      <PageHeader
        title={job.title}
        breadcrumbs={breadcrumbs}
        actions={
          <div className="d-flex flex-wrap align-items-center gap-2">
            <RiskBadge level={job.riskLevel} />
            <StatusBadge domain="job" status={job.status} audience="admin" size="md" />
          </div>
        }
      />

      {actions.length > 0 && (
        <div className="d-flex flex-wrap gap-2 mb-4">
          {actions.includes('approve') && (
            <button type="button" className="btn btn-success" onClick={() => setDialog('approve')}>
              <i className="bi bi-check2-circle me-1" aria-hidden="true" />
              {t.approve}
            </button>
          )}
          {actions.includes('reject') && (
            <button type="button" className="btn btn-outline-danger" onClick={() => setDialog('reject')}>
              <i className="bi bi-x-circle me-1" aria-hidden="true" />
              {t.reject}
            </button>
          )}
          {actions.includes('hide') && (
            <button type="button" className="btn btn-outline-danger" onClick={() => setDialog('hide')}>
              <i className="bi bi-eye-slash me-1" aria-hidden="true" />
              {t.hide}
            </button>
          )}
          {actions.includes('restore') && (
            <button type="button" className="btn btn-outline-success" onClick={() => setDialog('restore')}>
              <i className="bi bi-arrow-counterclockwise me-1" aria-hidden="true" />
              {t.restore}
            </button>
          )}
        </div>
      )}

      <JobDetailView job={job} aside={info} />

      <ConfirmDialog
        show={Boolean(dialog)}
        title={dialog ? (t[`${dialog}Title`] ?? t[dialog]) : ''}
        description={dialog ? (t[`${dialog}Text`] ?? '') : ''}
        confirmLabel={dialog ? t[dialog] : ''}
        tone={NEEDS_REASON.includes(dialog) ? 'danger' : 'default'}
        requireReason={NEEDS_REASON.includes(dialog)}
        reasonPresets={t.reasons}
        onConfirm={run}
        onCancel={() => setDialog(null)}
      />
    </>
  );
}
