import { useCallback, useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as adminApi from '../../../api/adminApi';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import PageHeader from '../../../components/common/PageHeader';
import StatusBadge from '../../../components/common/StatusBadge';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatDateTime } from '../../../utils/format';
import ApiErrorAlert from '../../auth/ApiErrorAlert';

const t = vi.admin.reports;

function Row({ label, children }) {
  return (
    <div className="row g-1 py-2 border-bottom small">
      <div className="col-4 text-body-secondary">{label}</div>
      <div className="col-8 fw-medium text-break">{children ?? '—'}</div>
    </div>
  );
}

/** Admin: xem và xử lý một báo cáo vi phạm. */
export default function AdminReportDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const ids = { hide: useId(), lock: useId(), note: useId() };
  const [state, setState] = useState({ loading: true, error: null, report: null });
  const [dialog, setDialog] = useState(null); // 'dismiss'
  const [resolving, setResolving] = useState(false);
  const [resolveForm, setResolveForm] = useState({ note: '', hideJob: true, lockEmployer: false });
  const [busy, setBusy] = useState(false);
  useDocumentTitle(state.report ? `${t.title} #${state.report.id}` : t.title);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      setState({ loading: false, error: null, report: await adminApi.getReport(id) });
    } catch (error) {
      setState({ loading: false, error, report: null });
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn, doneKey) => {
    setBusy(true);
    try {
      await fn();
      toast.success(t.done[doneKey]);
      setResolving(false);
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
      setDialog(null);
    }
  };

  const breadcrumbs = [{ label: t.back, to: '/admin/bao-cao-vi-pham' }, { label: `#${id}` }];
  if (state.loading && !state.report) {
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

  const r = state.report;
  const open = ['pending', 'reviewing'].includes(r.status);
  const noteValid = resolveForm.note.trim().length >= 5;

  return (
    <>
      <PageHeader
        title={`${t.reasons[r.reason]} — ${r.job?.title ?? r.employer?.name}`}
        subtitle={`${t.targetTypes[r.targetType]} · ${formatDateTime(r.createdAt)}`}
        breadcrumbs={breadcrumbs}
        actions={<StatusBadge domain="report" status={r.status} audience="admin" size="md" />}
      />

      {open && !resolving && (
        <div className="d-flex flex-wrap gap-2 mb-4">
          {r.status === 'pending' && (
            <button type="button" className="btn btn-outline-primary" disabled={busy} onClick={() => act(() => adminApi.reviewReport(r.id), 'review')}>
              <i className="bi bi-hourglass-split me-1" aria-hidden="true" />
              {t.review}
            </button>
          )}
          <button type="button" className="btn btn-danger" onClick={() => setResolving(true)}>
            <i className="bi bi-exclamation-octagon me-1" aria-hidden="true" />
            {t.resolve}
          </button>
          <button type="button" className="btn btn-outline-secondary" onClick={() => setDialog('dismiss')}>
            <i className="bi bi-dash-circle me-1" aria-hidden="true" />
            {t.dismiss}
          </button>
        </div>
      )}

      {resolving && (
        <section className="card border-danger mb-4">
          <div className="card-body">
            <h2 className="h6 fw-semibold">{t.resolveTitle}</h2>
            <p className="small text-body-secondary">{t.resolveText}</p>
            <label htmlFor={ids.note} className="form-label fw-medium">
              {t.note} <span className="text-danger">*</span>
            </label>
            <textarea
              id={ids.note}
              className="form-control mb-3"
              rows={3}
              maxLength={1000}
              placeholder={t.notePlaceholder}
              value={resolveForm.note}
              onChange={(e) => setResolveForm((p) => ({ ...p, note: e.target.value }))}
            />
            {r.job && (
              <div className="form-check">
                <input
                  id={ids.hide}
                  type="checkbox"
                  className="form-check-input"
                  checked={resolveForm.hideJob}
                  onChange={(e) => setResolveForm((p) => ({ ...p, hideJob: e.target.checked }))}
                />
                <label htmlFor={ids.hide} className="form-check-label">
                  {t.hideJob}
                </label>
              </div>
            )}
            {r.employer && r.employer.accountStatus !== 'locked' && (
              <div className="form-check">
                <input
                  id={ids.lock}
                  type="checkbox"
                  className="form-check-input"
                  checked={resolveForm.lockEmployer}
                  onChange={(e) => setResolveForm((p) => ({ ...p, lockEmployer: e.target.checked }))}
                />
                <label htmlFor={ids.lock} className="form-check-label">
                  {t.lockEmployer}
                </label>
              </div>
            )}
            <div className="d-flex gap-2 mt-3">
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy || !noteValid}
                onClick={() =>
                  act(
                    () =>
                      adminApi.resolveReport(r.id, {
                        note: resolveForm.note.trim(),
                        hideJob: Boolean(r.job) && resolveForm.hideJob,
                        lockEmployer: resolveForm.lockEmployer,
                      }),
                    'resolve',
                  )
                }
              >
                {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                {t.resolve}
              </button>
              <button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={() => setResolving(false)}>
                {vi.admin.common.cancel}
              </button>
            </div>
          </div>
        </section>
      )}

      <div className="row g-4">
        <div className="col-lg-7">
          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.detail}</h2>
              <Row label={t.columns.reason}>{t.reasons[r.reason]}</Row>
              <Row label={t.description}>
                <span style={{ whiteSpace: 'pre-line' }}>{r.description}</span>
              </Row>
              <Row label={t.evidence}>
                {r.evidenceUrl && (
                  <a href={r.evidenceUrl} target="_blank" rel="noreferrer nofollow">
                    {r.evidenceUrl}
                  </a>
                )}
              </Row>
              <Row label={t.reporter}>{r.reporter?.name ? `${r.reporter.name} (${r.reporter.email})` : r.reporter?.email}</Row>
            </div>
          </section>

          {!open && (
            <section className="card mb-4">
              <div className="card-body">
                <h2 className="h6 fw-semibold mb-2">{t.result}</h2>
                <Row label={t.note}>{r.resolutionNote}</Row>
                <Row label={t.handledBy}>{r.handledBy}</Row>
                <Row label={vi.admin.common.date}>{r.handledAt ? formatDateTime(r.handledAt) : null}</Row>
              </div>
            </section>
          )}

          <section className="card">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.related(r.related.length)}</h2>
              {r.related.length === 0 ? (
                <p className="small text-body-secondary mb-0">{t.relatedEmpty}</p>
              ) : (
                <ul className="list-unstyled small mb-0">
                  {r.related.map((other) => (
                    <li key={other.id} className="d-flex flex-wrap justify-content-between gap-2 border-bottom py-2">
                      <Link to={`/admin/bao-cao-vi-pham/${other.id}`}>
                        #{other.id} · {t.reasons[other.reason]}
                      </Link>
                      <span className="text-body-secondary">
                        {other.reporter} · {formatDateTime(other.createdAt)}
                      </span>
                      <StatusBadge domain="report" status={other.status} audience="admin" />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        <div className="col-lg-5">
          <section className="card">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.target}</h2>
              {r.job && (
                <>
                  <Row label={vi.jobBoard.fields.title}>{r.job.title}</Row>
                  <Row label={t.jobStatus}>
                    <StatusBadge
                      domain="job"
                      status={{ published: 'open', pending: 'pending_review' }[r.job.status] ?? r.job.status}
                      audience="admin"
                    />
                  </Row>
                </>
              )}
              {r.employer && (
                <>
                  <Row label={vi.admin.users.companyName}>{r.employer.name}</Row>
                  <Row label={t.accountStatus}>
                    <StatusBadge domain="account" status={r.employer.accountStatus} audience="admin" />
                  </Row>
                </>
              )}
              <div className="d-flex flex-column gap-1 mt-3 small">
                {r.job && <Link to={`/admin/kiem-duyet-tin/${r.job.id}`}>{t.openJob}</Link>}
                {r.employer && <Link to={`/admin/nguoi-dung/${r.employer.userId}`}>{t.openUser}</Link>}
              </div>
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        show={dialog === 'dismiss'}
        title={t.dismissTitle}
        description={t.dismissText}
        confirmLabel={t.dismiss}
        requireReason
        reasonPresets={t.dismissPresets}
        onConfirm={(note) => act(() => adminApi.dismissReport(r.id, note), 'dismiss')}
        onCancel={() => setDialog(null)}
      />
    </>
  );
}
