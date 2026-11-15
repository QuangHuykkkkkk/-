import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as recruitmentApi from '../../api/recruitmentApi';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import { InterviewSummary } from '../../components/recruitment/InterviewSummary';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { formatDate } from '../../utils/format';
import ApiErrorAlert from '../auth/ApiErrorAlert';
import InterviewDialog from './recruitment/InterviewDialog';

const t = vi.recruit.interviews;
const TABS = ['upcoming', 'requests', 'past'];

/** Gom các buổi phỏng vấn theo ngày */
const groupByDay = (items) => {
  const groups = new Map();
  for (const item of items) {
    const key = formatDate(item.scheduledAt);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.entries()];
};

/** Nhà tuyển dụng: lịch phỏng vấn. */
export default function EmployerInterviewPage() {
  useDocumentTitle(t.title);
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.includes(searchParams.get('tab')) ? searchParams.get('tab') : 'upcoming';
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [dialog, setDialog] = useState(null); // { type: 'edit'|'cancel'|'reject', interview }
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      setState({ loading: false, error: null, data: await recruitmentApi.listInterviews(tab) });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (interview, fn, doneKey) => {
    setBusyId(interview.id);
    try {
      await fn();
      toast.success(t.done[doneKey]);
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
      setDialog(null);
    }
  };

  const data = state.data;
  const actions = (i) => {
    const busy = busyId === i.id;
    const past = new Date(i.scheduledAt) < new Date();
    return (
      <>
        <Link to={`/ntd/ung-vien/${i.applicationId}`} className="btn btn-sm btn-outline-secondary">
          {t.viewCandidate}
        </Link>
        {i.status === 'reschedule_requested' && (
          <>
            <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => run(i, () => recruitmentApi.respondReschedule(i.id, true), 'accept')}>
              {t.accept}
            </button>
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => setDialog({ type: 'reject', interview: i })}>
              {t.reject}
            </button>
          </>
        )}
        {['scheduled', 'confirmed', 'reschedule_requested'].includes(i.status) && !past && (
          <button type="button" className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => setDialog({ type: 'edit', interview: i })}>
            {t.reschedule}
          </button>
        )}
        {['scheduled', 'confirmed'].includes(i.status) && past && (
          <button type="button" className="btn btn-sm btn-success" disabled={busy} onClick={() => run(i, () => recruitmentApi.completeInterview(i.id), 'complete')}>
            {t.complete}
          </button>
        )}
        {['scheduled', 'confirmed', 'reschedule_requested'].includes(i.status) && (
          <button type="button" className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => setDialog({ type: 'cancel', interview: i })}>
            {t.cancel}
          </button>
        )}
      </>
    );
  };

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <ul className="nav nav-tabs mb-3">
        {TABS.map((key) => (
          <li className="nav-item" key={key}>
            <button type="button" className={`nav-link ${key === tab ? 'active' : ''}`} onClick={() => setSearchParams(key === 'upcoming' ? {} : { tab: key })}>
              {t.tabs[key]}
              {data && key !== 'past' && data.counts[key] > 0 && (
                <span className={`badge ms-2 ${key === 'requests' ? 'text-bg-danger' : 'text-bg-secondary'}`}>{data.counts[key]}</span>
              )}
            </button>
          </li>
        ))}
      </ul>

      {state.error && <ApiErrorAlert error={state.error} onRetry={load} />}
      {state.loading && !data && (
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      )}
      {data && data.items.length === 0 && <EmptyState icon="bi-calendar-event" title={t.emptyTitle} description={t.emptyText[tab]} />}

      <div className={state.loading ? 'opacity-50' : ''}>
        {data &&
          groupByDay(data.items).map(([day, items]) => (
            <section key={day} className="mb-4">
              <h2 className="h6 fw-semibold text-body-secondary mb-2">{day}</h2>
              <div className="d-flex flex-column gap-2">
                {items.map((i) => (
                  <div key={i.id} className="card">
                    <div className="card-body">
                      <div className="mb-2">
                        <span className="fw-semibold">{i.candidate.name}</span>
                        <span className="text-body-secondary small"> · {i.job.title}</span>
                        {i.candidate.phone && (
                          <a href={`tel:${i.candidate.phone}`} className="small ms-2">
                            <i className="bi bi-telephone me-1" aria-hidden="true" />
                            {i.candidate.phone}
                          </a>
                        )}
                      </div>
                      <InterviewSummary interview={i} audience="employer">
                        {actions(i)}
                      </InterviewSummary>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
      </div>

      <InterviewDialog
        show={dialog?.type === 'edit'}
        interview={dialog?.type === 'edit' ? dialog.interview : undefined}
        onClose={() => setDialog(null)}
        onSaved={() => {
          setDialog(null);
          toast.success(t.done.update);
          load();
        }}
      />
      <ConfirmDialog
        show={dialog?.type === 'cancel'}
        title={t.cancelTitle}
        description={t.cancelText}
        confirmLabel={t.cancel}
        tone="danger"
        requireReason
        reasonPresets={t.cancelPresets}
        onConfirm={(reason) => run(dialog.interview, () => recruitmentApi.cancelInterview(dialog.interview.id, reason), 'cancel')}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        show={dialog?.type === 'reject'}
        title={t.rejectTitle}
        description={t.rejectText}
        confirmLabel={t.reject}
        requireReason
        onConfirm={(note) => run(dialog.interview, () => recruitmentApi.respondReschedule(dialog.interview.id, false, note), 'reject')}
        onCancel={() => setDialog(null)}
      />
    </>
  );
}
