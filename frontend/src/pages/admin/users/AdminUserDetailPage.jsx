import { useCallback, useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as adminApi from '../../../api/adminApi';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import PageHeader from '../../../components/common/PageHeader';
import StatusBadge from '../../../components/common/StatusBadge';
import useAuth from '../../../hooks/useAuth';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatDate, formatDateTime } from '../../../utils/format';
import ApiErrorAlert from '../../auth/ApiErrorAlert';

const t = vi.admin.users;
const ROLES = ['student', 'employer', 'admin'];

function Row({ label, children }) {
  return (
    <div className="row g-1 py-2 border-bottom small">
      <div className="col-5 text-body-secondary">{label}</div>
      <div className="col-7 fw-medium text-break">{children ?? '—'}</div>
    </div>
  );
}

/** Admin: chi tiết một người dùng, khoá / mở khoá, đổi vai trò. */
export default function AdminUserDetailPage() {
  const { id } = useParams();
  const { user: me } = useAuth();
  const toast = useToast();
  const roleId = useId();
  const [state, setState] = useState({ loading: true, error: null, user: null });
  const [dialog, setDialog] = useState(null); // 'lock' | 'unlock' | 'role'
  const [newRole, setNewRole] = useState('');
  useDocumentTitle(state.user?.email ?? t.title);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const user = await adminApi.getUser(id);
      setState({ loading: false, error: null, user });
      setNewRole(ROLES.find((r) => r !== user.role));
    } catch (error) {
      setState({ loading: false, error, user: null });
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (reason) => {
    try {
      if (dialog === 'lock') await adminApi.lockUser(id, reason);
      if (dialog === 'unlock') await adminApi.unlockUser(id);
      if (dialog === 'role') await adminApi.changeRole(id, newRole);
      toast.success(t.done[dialog]);
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setDialog(null);
    }
  };

  const breadcrumbs = [{ label: t.back, to: '/admin/nguoi-dung' }, { label: state.user?.email ?? '…' }];
  if (state.loading && !state.user) {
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

  const u = state.user;
  const isSelf = u.id === me.id;
  const e = u.employer;

  return (
    <>
      <PageHeader
        title={u.fullName || u.email}
        subtitle={u.fullName ? u.email : undefined}
        breadcrumbs={breadcrumbs}
        actions={
          <div className="d-flex flex-wrap align-items-center gap-2">
            <span className="badge rounded-pill badge-soft badge-soft-neutral">{vi.admin.roles[u.role]}</span>
            <StatusBadge domain="account" status={u.status} audience="admin" size="md" />
          </div>
        }
      />

      {isSelf ? (
        <div className="alert alert-info small">{t.self}</div>
      ) : (
        <div className="d-flex flex-wrap gap-2 mb-4">
          {u.status === 'locked' ? (
            <button type="button" className="btn btn-outline-success" onClick={() => setDialog('unlock')}>
              <i className="bi bi-unlock me-1" aria-hidden="true" />
              {t.unlock}
            </button>
          ) : (
            <button type="button" className="btn btn-outline-danger" onClick={() => setDialog('lock')}>
              <i className="bi bi-lock me-1" aria-hidden="true" />
              {t.lock}
            </button>
          )}
          <button type="button" className="btn btn-outline-secondary" onClick={() => setDialog('role')}>
            <i className="bi bi-person-gear me-1" aria-hidden="true" />
            {t.changeRole}
          </button>
        </div>
      )}

      {u.status === 'locked' && (
        <div className="alert alert-danger">
          <div className="fw-semibold">
            {t.lockedReason}: {u.lockedReason}
          </div>
          <div className="small">
            {t.lockedAt}: {formatDateTime(u.lockedAt)}
          </div>
        </div>
      )}

      <div className="row g-4">
        <div className="col-lg-6">
          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.account}</h2>
              <Row label={t.email}>{u.email}</Row>
              <Row label={t.fullName}>{u.fullName}</Row>
              <Row label={t.phone}>{u.phone}</Row>
              <Row label={t.emailVerifiedAt}>{u.emailVerifiedAt ? formatDateTime(u.emailVerifiedAt) : null}</Row>
              <Row label={t.createdAt}>{formatDateTime(u.createdAt)}</Row>
              <Row label={t.lastLoginAt}>{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : null}</Row>
              <Row label={t.reportsSubmitted}>{u.reportsSubmitted}</Row>
            </div>
          </section>

          {e && (
            <section className="card mb-4">
              <div className="card-body">
                <h2 className="h6 fw-semibold mb-2">{t.employer}</h2>
                <Row label={t.companyName}>{e.companyName}</Row>
                <Row label={t.taxCode}>{e.taxCode}</Row>
                <Row label={t.verification}>
                  <StatusBadge domain="verification" status={e.verificationStatus === 'unverified' ? 'not_submitted' : e.verificationStatus} audience="admin" />
                  {e.verifiedAt && <span className="ms-2 text-body-secondary">{formatDate(e.verifiedAt)}</span>}
                </Row>
                <Row label={t.jobs}>
                  {e.totalJobs}
                  {Object.keys(e.jobs).length > 0 && (
                    <span className="text-body-secondary">
                      {' '}
                      ({Object.entries(e.jobs)
                        .map(([s, n]) => `${vi.status.job[{ published: 'open', pending: 'pending_review' }[s] ?? s] ?? s}: ${n}`)
                        .join(' · ')})
                    </span>
                  )}
                </Row>
                <Row label={t.reportsReceived}>
                  {e.reportsReceived > 0 ? <span className="text-danger fw-semibold">{e.reportsReceived}</span> : 0}
                </Row>
                <div className="mt-2 d-flex flex-wrap gap-3 small">
                  <Link to={`/admin/kiem-duyet-tin?trang-thai=all&q=${encodeURIComponent(e.companyName)}`}>{t.viewJobs}</Link>
                </div>
              </div>
            </section>
          )}
        </div>

        <div className="col-lg-6">
          <section className="card">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.history}</h2>
              {u.history.length === 0 ? (
                <p className="small text-body-secondary mb-0">{t.historyEmpty}</p>
              ) : (
                <ul className="list-unstyled small mb-0 d-flex flex-column gap-2">
                  {u.history.map((log) => (
                    <li key={log.id} className="border-bottom pb-2">
                      <div>{log.summary}</div>
                      <div className="text-body-tertiary">
                        {log.actor ?? vi.admin.common.system} · {formatDateTime(log.createdAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        show={dialog === 'lock'}
        title={t.lockTitle}
        description={t.lockText}
        confirmLabel={t.lock}
        tone="danger"
        requireReason
        reasonPresets={t.lockReasons}
        onConfirm={run}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        show={dialog === 'unlock'}
        title={t.unlockTitle}
        description={t.unlockText}
        confirmLabel={t.unlock}
        onConfirm={run}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        show={dialog === 'role'}
        title={t.roleTitle}
        description={
          <>
            <p>{t.roleText}</p>
            <label htmlFor={roleId} className="form-label fw-semibold">
              {t.newRole}
            </label>
            <select id={roleId} className="form-select" value={newRole} onChange={(ev) => setNewRole(ev.target.value)}>
              {ROLES.filter((r) => r !== u.role).map((r) => (
                <option key={r} value={r}>
                  {vi.admin.roles[r]}
                </option>
              ))}
            </select>
          </>
        }
        confirmLabel={t.changeRole}
        onConfirm={run}
        onCancel={() => setDialog(null)}
      />
    </>
  );
}
