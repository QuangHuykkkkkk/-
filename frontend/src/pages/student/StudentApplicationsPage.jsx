import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import * as recruitmentApi from '../../api/recruitmentApi';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import EmptyState from '../../components/common/EmptyState';
import FormDialog from '../../components/common/FormDialog';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { InterviewSummary, OfferSummary } from '../../components/recruitment/InterviewSummary';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { formatDateTime, timeAgo } from '../../utils/format';
import { jobSalaryText } from '../../utils/jobFormat';
import ApiErrorAlert from '../auth/ApiErrorAlert';

const t = vi.recruit.mine;
const ACTIVE = ['applied', 'reviewing', 'shortlisted', 'interviewing', 'offered'];

/** Sinh viên: đơn ứng tuyển + phỏng vấn + đề nghị nhận việc. */
export default function StudentApplicationsPage() {
  useDocumentTitle(t.title);
  const toast = useToast();
  const ids = { at: useId(), reason: useId() };
  const [state, setState] = useState({ loading: true, error: null, items: null });
  const [dialog, setDialog] = useState(null); // { type, target }
  const [busy, setBusy] = useState(false);
  const [reschedule, setReschedule] = useState({ proposedAt: '', reason: '' });
  const [rescheduleErrors, setRescheduleErrors] = useState({});

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      setState({ loading: false, error: null, items: await recruitmentApi.myApplications() });
    } catch (error) {
      setState({ loading: false, error, items: null });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn, doneKey) => {
    setBusy(true);
    try {
      await fn();
      toast.success(t.done[doneKey]);
      setDialog(null);
      await load();
    } catch (error) {
      if (error.data?.errors) setRescheduleErrors(error.data.errors);
      else {
        toast.error(error.message);
        setDialog(null);
      }
    } finally {
      setBusy(false);
    }
  };

  const openReschedule = (interview) => {
    setReschedule({ proposedAt: '', reason: '' });
    setRescheduleErrors({});
    setDialog({ type: 'reschedule', target: interview });
  };

  const header = <PageHeader title={t.title} subtitle={t.subtitle} />;
  if (state.loading && !state.items) {
    return (
      <>
        {header}
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      </>
    );
  }
  if (state.error) {
    return (
      <>
        {header}
        <ApiErrorAlert error={state.error} onRetry={load} />
      </>
    );
  }

  return (
    <>
      {header}
      {state.items.length === 0 && (
        <EmptyState
          icon="bi-file-earmark-text"
          title={t.emptyTitle}
          description={t.emptyText}
          action={
            <Link to="/viec-lam" className="btn btn-primary">
              {t.findJobs}
            </Link>
          }
        />
      )}

      <div className="d-flex flex-column gap-3">
        {state.items.map((app) => {
          const interview = app.interviews.find((i) => ['scheduled', 'confirmed', 'reschedule_requested'].includes(i.status));
          const offer = app.offers[0];
          return (
            <article key={app.id} className="card">
              <div className="card-body">
                <div className="d-flex flex-wrap justify-content-between gap-2 mb-1">
                  <h2 className="h6 fw-semibold mb-0">
                    <Link to={`/viec-lam/${app.job.id}`} className="text-decoration-none">
                      {app.job.title}
                    </Link>
                  </h2>
                  <StatusBadge domain="application" status={app.status} audience="student" />
                </div>
                <div className="small text-body-secondary mb-2">
                  {app.job.employerName} · {jobSalaryText(app.job)}
                  {app.job.province && ` · ${app.job.province}`} · {vi.recruit.candidates.appliedAt(timeAgo(app.appliedAt))}
                </div>

                {interview && (
                  <div className="mb-2">
                    <div className="small fw-semibold mb-1">{t.interview}</div>
                    <InterviewSummary interview={interview} audience="student">
                      {interview.status === 'scheduled' && (
                        <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => run(() => recruitmentApi.confirmInterview(interview.id), 'confirm')}>
                          {t.confirm}
                        </button>
                      )}
                      {['scheduled', 'confirmed'].includes(interview.status) && (
                        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openReschedule(interview)}>
                          {t.requestReschedule}
                        </button>
                      )}
                    </InterviewSummary>
                  </div>
                )}

                {offer && (
                  <div className="mb-2">
                    <div className="small fw-semibold mb-1">{t.offer}</div>
                    <OfferSummary offer={offer} audience="student">
                      {offer.status === 'pending' && (
                        <>
                          <button type="button" className="btn btn-sm btn-success" onClick={() => setDialog({ type: 'accept', target: offer })}>
                            {t.accept}
                          </button>
                          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setDialog({ type: 'decline', target: offer })}>
                            {t.decline}
                          </button>
                        </>
                      )}
                    </OfferSummary>
                  </div>
                )}

                {ACTIVE.includes(app.status) && (
                  <button type="button" className="btn btn-link btn-sm text-danger px-0" onClick={() => setDialog({ type: 'withdraw', target: app })}>
                    {t.withdraw}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <FormDialog
        show={dialog?.type === 'reschedule'}
        title={t.rescheduleTitle}
        submitLabel={t.send}
        busy={busy}
        onClose={() => setDialog(null)}
        onSubmit={() =>
          run(
            () =>
              recruitmentApi.requestReschedule(dialog.target.id, {
                proposedAt: reschedule.proposedAt ? new Date(reschedule.proposedAt).toISOString() : '',
                reason: reschedule.reason,
              }),
            'reschedule',
          )
        }
      >
        {dialog?.target && <p className="small text-body-secondary">{formatDateTime(dialog.target.scheduledAt)}</p>}
        <label htmlFor={ids.at} className="form-label fw-medium">
          {t.proposedAt}
        </label>
        <input
          id={ids.at}
          type="datetime-local"
          className={`form-control ${rescheduleErrors.proposedAt ? 'is-invalid' : ''}`}
          value={reschedule.proposedAt}
          onChange={(e) => setReschedule((p) => ({ ...p, proposedAt: e.target.value }))}
        />
        {rescheduleErrors.proposedAt && <div className="invalid-feedback">{rescheduleErrors.proposedAt}</div>}
        <label htmlFor={ids.reason} className="form-label fw-medium mt-3">
          {t.reason}
        </label>
        <textarea
          id={ids.reason}
          className={`form-control ${rescheduleErrors.reason ? 'is-invalid' : ''}`}
          rows={3}
          maxLength={1000}
          placeholder={t.reasonPlaceholder}
          value={reschedule.reason}
          onChange={(e) => setReschedule((p) => ({ ...p, reason: e.target.value }))}
        />
        {rescheduleErrors.reason && <div className="invalid-feedback">{rescheduleErrors.reason}</div>}
      </FormDialog>

      <ConfirmDialog
        show={dialog?.type === 'accept'}
        title={t.acceptTitle}
        description={t.acceptText}
        confirmLabel={t.accept}
        onConfirm={() => run(() => recruitmentApi.acceptOffer(dialog.target.id), 'accept')}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        show={dialog?.type === 'decline'}
        title={t.declineTitle}
        description={t.declineText}
        confirmLabel={t.decline}
        tone="danger"
        onConfirm={() => run(() => recruitmentApi.declineOffer(dialog.target.id), 'decline')}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        show={dialog?.type === 'withdraw'}
        title={t.withdrawTitle}
        description={t.withdrawText}
        confirmLabel={t.withdraw}
        tone="danger"
        onConfirm={() => run(() => recruitmentApi.withdrawApplication(dialog.target.id), 'withdraw')}
        onCancel={() => setDialog(null)}
      />
    </>
  );
}
