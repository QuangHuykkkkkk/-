import { useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getUser, revokeUserSessions, unlockUser } from '../../../api/adminUsersApi';
import LockAccountModal from '../../../components/admin/LockAccountModal';
import AuditLog from '../../../components/audit/AuditLog';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import EmptyState from '../../../components/common/EmptyState';
import LoadError from '../../../components/common/LoadError';
import SkeletonBlocks from '../../../components/common/SkeletonBlocks';
import StatusBadge from '../../../components/common/StatusBadge';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatDate, formatDateTime, formatNumber } from '../../../utils/format';
import { newIdempotencyKey } from '../../../utils/studentProfile';
import { UserAvatar } from './UsersPage';
import '../moderation/Moderation.css';

const t = vi.adminUsers;
/** Tab trên URL (?tab=) */
const TABS = [
  ['', 'overview'],
  ['lich-su', 'history'],
  ['hoat-dong', 'activity'],
  ['phien', 'sessions'],
];
const DEVICE_ICONS = { mobile: 'bi-phone', tablet: 'bi-tablet', desktop: 'bi-laptop', unknown: 'bi-question-circle' };

function InfoCard({ title, children }) {
  return (
    <div className="col-lg-6">
      <section className="card h-100">
        <div className="card-body">
          <h2 className="h6 fw-bold mb-3">{title}</h2>
          {children}
        </div>
      </section>
    </div>
  );
}

function Rows({ rows }) {
  return (
    <dl className="mb-0">
      {rows.map(([label, value]) => (
        <div className="row g-1 mb-2" key={label}>
          <dt className="col-5 fw-normal text-body-secondary">{label}</dt>
          <dd className="col-7 mb-0 text-break">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Số lượng theo trạng thái */
function StatusCounts({ domain, counts, empty }) {
  const rows = Object.entries(counts);
  if (!rows.length) return <p className="text-body-secondary mb-0">{empty}</p>;
  return (
    <ul className="list-unstyled mb-0">
      {rows.map(([status, count]) => (
        <li key={status} className="d-flex justify-content-between align-items-center border-bottom py-2">
          <StatusBadge domain={domain} status={status} audience="admin" />
          <strong>{formatNumber(count)}</strong>
        </li>
      ))}
    </ul>
  );
}

function ReportsReceived({ reports }) {
  if (!reports.total) return <p className="text-body-secondary mb-0">{t.noReports}</p>;
  return (
    <>
      <p className="mb-2">
        <strong>{formatNumber(reports.total)}</strong>
        {reports.open > 0 && <span className="text-body-secondary"> · {t.reportsOpen(reports.open)}</span>}
      </p>
      <ul className="list-unstyled small">
        {Object.entries(reports.byResolution).map(([key, count]) => (
          <li key={key}>
            {vi.adminReports.resolutions[key] ?? t.otherResolution}: <strong>{count}</strong>
          </li>
        ))}
      </ul>
      <ul className="list-unstyled small mb-0">
        {reports.recent.map((r) => (
          <li key={r.id} className="border-top py-1">
            <Link to={`/admin/bao-cao/${r.id}`}>#{r.id}</Link> {r.reason}: {r.targetTitle} ({formatDate(r.createdAt)})
          </li>
        ))}
      </ul>
    </>
  );
}

function Overview({ data }) {
  const { user, profileSummary: profile, counts } = data;
  return (
    <div className="row g-3">
      <InfoCard title={t.account}>
        <Rows
          rows={[
            [t.columns.role, vi.roles[user.role]],
            [t.emailVerified, user.emailVerifiedAt ? formatDateTime(user.emailVerifiedAt) : t.notVerified],
            [t.columns.createdAt, formatDateTime(user.createdAt)],
            [t.columns.lastLoginAt, user.lastLoginAt ? formatDateTime(user.lastLoginAt) : t.never],
            ...(counts.reportsSent !== undefined ? [[t.reportsSent, formatNumber(counts.reportsSent)]] : []),
          ]}
        />
      </InfoCard>
      {user.role === 'student' && (
        <>
          <InfoCard title={t.studentProfile}>
            <Rows
              rows={[
                [t.school, profile.school ?? t.notProvided],
                [t.major, profile.major ?? t.notProvided],
              ]}
            />
          </InfoCard>
          <InfoCard title={t.applications}>
            <StatusCounts domain="application" counts={counts.applicationsByStatus} empty={t.noApplications} />
          </InfoCard>
        </>
      )}
      {user.role === 'employer' && (
        <>
          <InfoCard title={t.employerProfile}>
            {profile ? (
              <>
                <Rows
                  rows={[
                    [t.company, profile.companyName],
                    [t.legalName, profile.legalName],
                    [t.columns.verification, <StatusBadge key="v" domain="verification" status={profile.verification} audience="admin" />],
                  ]}
                />
                {profile.verificationRequestId && <Link to={`/admin/xac-minh/${profile.verificationRequestId}`}>{t.viewVerification}</Link>}
              </>
            ) : (
              <p className="text-body-secondary mb-0">{t.noEmployerProfile}</p>
            )}
          </InfoCard>
          <InfoCard title={t.jobs}>
            <StatusCounts domain="job" counts={counts.jobsByStatus} empty={t.noJobs} />
          </InfoCard>
          <InfoCard title={t.reportsReceived}>
            <ReportsReceived reports={counts.reportsReceived} />
          </InfoCard>
        </>
      )}
    </div>
  );
}

function StatusHistory({ history }) {
  if (!history.length) return <EmptyState icon="bi-clock-history" title={t.historyEmpty} />;
  const label = (status) => (status ? vi.status.account[status] : '—');
  return (
    <div className="card">
      <div className="card-body">
        <ol className="list-unstyled mb-0 moderation-timeline">
          {history.map((h) => (
            <li key={h.id} className="pb-3">
              <div className="d-flex flex-wrap align-items-center gap-2">
                <span>{label(h.from)}</span>
                <i className="bi bi-arrow-right" aria-hidden="true" />
                <StatusBadge domain="account" status={h.to} audience="admin" />
              </div>
              <div className="small text-body-secondary">
                {formatDateTime(h.createdAt)} · {h.actor?.name ?? t.system}
              </div>
              {h.reason && (
                <div className="small">
                  {t.reason}: {h.reason}
                </div>
              )}
              {h.publicMessage && h.publicMessage !== h.reason && (
                <div className="small">
                  {t.shown}: {h.publicMessage}
                </div>
              )}
              {h.reportId && (
                <Link to={`/admin/bao-cao/${h.reportId}`} className="small">
                  {t.relatedReport(h.reportId)}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Sessions({ sessions, canRevoke, onRevoke }) {
  if (!sessions.length) {
    return (
      <div className="card">
        <EmptyState icon="bi-laptop" title={t.sessionsEmpty} />
      </div>
    );
  }
  return (
    <>
      {canRevoke && (
        <div className="text-end mb-2">
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={onRevoke}>
            <i className="bi bi-box-arrow-right me-1" aria-hidden="true" />
            {t.revokeAll}
          </button>
        </div>
      )}
      <div className="card">
        <div className="table-responsive" tabIndex={0} role="region" aria-label={t.tabs.sessions}>
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                {[t.device, vi.audit.ip, t.startedAt, t.expiresAt].map((label) => (
                  <th key={label} scope="col" className="text-nowrap">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td>
                    <i className={`bi ${DEVICE_ICONS[s.device]} me-2`} aria-hidden="true" />
                    {s.label}
                  </td>
                  <td>{s.ipMasked ?? '—'}</td>
                  <td className="text-nowrap">{formatDateTime(s.startedAt)}</td>
                  <td className="text-nowrap">{formatDateTime(s.expiresAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/** /admin/nguoi-dung/:id — chi tiết người dùng, khoá / mở khoá */
export default function UserDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const { data, error, reload } = useFetch(() => getUser(id), [id]);
  const detail = data?.user.id === Number(id) ? data : null;
  const [dialog, setDialog] = useState(null); // 'lock' | 'unlock' | 'revoke'
  const unlockKey = useRef('');
  useDocumentTitle(detail?.user.name ?? t.title);

  const tab = TABS.find(([slug]) => slug === (searchParams.get('tab') ?? '')) ?? TABS[0];
  const back = (
    <Link to="/admin/nguoi-dung" className="btn btn-sm btn-link px-0 mb-2">
      <i className="bi bi-chevron-left me-1" aria-hidden="true" />
      {t.back}
    </Link>
  );

  if (error && !detail) {
    return (
      <>
        {back}
        {error.status === 404 ? <EmptyState icon="bi-person-x" title={t.notFound} /> : <LoadError message={t.loadError} onRetry={reload} />}
      </>
    );
  }
  if (!detail) return <SkeletonBlocks heights={[80, 44, 260]} />;

  const { user, allowedActions } = detail;

  const run = async (action) => {
    try {
      await action();
    } catch (err) {
      toast.error(err?.message || vi.errors.generic);
    } finally {
      setDialog(null);
      reload();
    }
  };

  return (
    <>
      {back}
      <header className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <UserAvatar user={user} size={48} />
        <div className="min-w-0 me-auto">
          <h1 className="h3 fw-bold mb-1 text-break">{user.name}</h1>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <span className="text-body-secondary text-break">{user.email}</span>
            <span className="badge rounded-pill badge-soft badge-soft-neutral">{vi.roles[user.role]}</span>
            <StatusBadge domain="account" status={user.status} audience="admin" />
          </div>
        </div>
        {allowedActions.includes('lock') && (
          <button type="button" className="btn btn-outline-danger" onClick={() => setDialog('lock')}>
            <i className="bi bi-lock me-1" aria-hidden="true" />
            {t.lock}
          </button>
        )}
        {allowedActions.includes('unlock') && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              unlockKey.current = newIdempotencyKey();
              setDialog('unlock');
            }}
          >
            <i className="bi bi-unlock me-1" aria-hidden="true" />
            {t.unlock}
          </button>
        )}
      </header>

      {user.status === 'locked' && user.lockReason && (
        <div className="alert alert-danger" role="status">
          <span className="fw-semibold">{t.lockedReason}:</span> {user.lockReason}
        </div>
      )}

      <ul className="nav nav-tabs flex-nowrap overflow-auto mb-3">
        {TABS.map(([slug, key]) => (
          <li className="nav-item" key={key}>
            <Link
              to={`/admin/nguoi-dung/${id}${slug ? `?tab=${slug}` : ''}`}
              className={`nav-link text-nowrap ${tab[1] === key ? 'active' : ''}`}
              aria-current={tab[1] === key ? 'page' : undefined}
            >
              {t.tabs[key]}
            </Link>
          </li>
        ))}
      </ul>

      {tab[1] === 'overview' && <Overview data={detail} />}
      {tab[1] === 'history' && <StatusHistory history={detail.statusHistory} />}
      {tab[1] === 'activity' && <AuditLog userId={user.id} />}
      {tab[1] === 'sessions' && (
        <Sessions sessions={detail.sessions} canRevoke={allowedActions.includes('revoke_sessions')} onRevoke={() => setDialog('revoke')} />
      )}

      <LockAccountModal
        show={dialog === 'lock'}
        userId={user.id}
        onLocked={() => {
          setDialog(null);
          toast.success(vi.lockAccount.done);
          reload();
        }}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        show={dialog === 'unlock'}
        title={t.unlockTitle(user.name)}
        description={user.role === 'employer' ? t.unlockEmployer : t.unlockStudent}
        confirmLabel={t.unlock}
        requireReason
        onConfirm={(reason) =>
          run(async () => {
            await unlockUser(user.id, reason, unlockKey.current);
            toast.success(t.unlocked);
          })
        }
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        show={dialog === 'revoke'}
        tone="danger"
        title={`${t.revokeAll}?`}
        description={t.revokeAllText}
        confirmLabel={t.revokeAll}
        onConfirm={() =>
          run(async () => {
            const result = await revokeUserSessions(user.id);
            toast.success(t.revoked(result.revokedSessions));
          })
        }
        onCancel={() => setDialog(null)}
      />
    </>
  );
}
