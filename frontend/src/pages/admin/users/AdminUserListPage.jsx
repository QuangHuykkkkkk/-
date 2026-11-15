import { useCallback, useEffect, useId, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import * as adminApi from '../../../api/adminApi';
import EmptyState from '../../../components/common/EmptyState';
import PageHeader from '../../../components/common/PageHeader';
import Pagination from '../../../components/common/Pagination';
import StatusBadge from '../../../components/common/StatusBadge';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatDate, timeAgo } from '../../../utils/format';
import ApiErrorAlert from '../../auth/ApiErrorAlert';
import CreateAdminDialog from './CreateAdminDialog';

const t = vi.admin.users;
const ROLES = ['student', 'employer', 'admin'];
const STATUSES = ['active', 'unverified', 'locked'];
const PAGE_SIZE = 15;

/** Admin: danh sách người dùng. */
export default function AdminUserListPage() {
  useDocumentTitle(t.title);
  const ids = { q: useId(), role: useId(), status: useId() };
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const role = ROLES.includes(searchParams.get('vai-tro')) ? searchParams.get('vai-tro') : '';
  const status = STATUSES.includes(searchParams.get('trang-thai')) ? searchParams.get('trang-thai') : '';
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);
  const [keyword, setKeyword] = useState(q);
  const [creating, setCreating] = useState(false);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await adminApi.listUsers({ q: q || undefined, role: role || undefined, status: status || undefined, page, pageSize: PAGE_SIZE });
      setState({ loading: false, error: null, data });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, [q, role, status, page]);

  useEffect(() => {
    load();
  }, [load]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('trang');
    setSearchParams(next);
  };

  const data = state.data;
  return (
    <>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            <i className="bi bi-person-plus me-1" aria-hidden="true" />
            {t.createAdmin}
          </button>
        }
      />

      <section className="card mb-3">
        <div className="card-body py-3">
          <form
            className="row g-2 align-items-end"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              setParam('q', keyword.trim());
            }}
          >
            <div className="col-md-6">
              <label htmlFor={ids.q} className="form-label small fw-medium mb-1">
                {vi.admin.common.search}
              </label>
              <div className="input-group input-group-sm">
                <input id={ids.q} className="form-control" placeholder={t.searchPlaceholder} value={keyword} onChange={(e) => setKeyword(e.target.value)} />
                <button type="submit" className="btn btn-outline-primary" aria-label={vi.admin.common.search}>
                  <i className="bi bi-search" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <label htmlFor={ids.role} className="form-label small fw-medium mb-1">
                {t.role}
              </label>
              <select id={ids.role} className="form-select form-select-sm" value={role} onChange={(e) => setParam('vai-tro', e.target.value)}>
                <option value="">{vi.admin.common.all}</option>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {vi.admin.roles[r]}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6 col-md-3">
              <label htmlFor={ids.status} className="form-label small fw-medium mb-1">
                {t.status}
              </label>
              <select id={ids.status} className="form-select form-select-sm" value={status} onChange={(e) => setParam('trang-thai', e.target.value)}>
                <option value="">{vi.admin.common.all}</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {vi.status.account[s]}
                  </option>
                ))}
              </select>
            </div>
          </form>
        </div>
      </section>

      {state.error && <ApiErrorAlert error={state.error} onRetry={load} />}
      {state.loading && !data && (
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      )}
      {data && data.items.length === 0 && <EmptyState icon="bi-people" title={t.emptyTitle} description={t.emptyText} />}

      {data && data.items.length > 0 && (
        <div className={`card ${state.loading ? 'opacity-50' : ''}`}>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">{t.columns.user}</th>
                  <th scope="col">{t.columns.role}</th>
                  <th scope="col">{t.columns.status}</th>
                  <th scope="col">{t.columns.employer}</th>
                  <th scope="col">{t.columns.createdAt}</th>
                  <th scope="col">{t.columns.lastLogin}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <Link to={`/admin/nguoi-dung/${u.id}`} className="fw-semibold text-decoration-none">
                        {u.fullName || u.email}
                      </Link>
                      {u.fullName && <div className="small text-body-secondary">{u.email}</div>}
                    </td>
                    <td className="small">{vi.admin.roles[u.role]}</td>
                    <td>
                      <StatusBadge domain="account" status={u.status} audience="admin" />
                    </td>
                    <td className="small">
                      {u.employer ? (
                        <>
                          {u.employer.companyName}
                          <div>
                            <StatusBadge
                              domain="verification"
                              status={u.employer.verificationStatus === 'unverified' ? 'not_submitted' : u.employer.verificationStatus}
                              audience="admin"
                            />
                          </div>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="small">{formatDate(u.createdAt)}</td>
                    <td className="small text-body-secondary">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data && data.total > PAGE_SIZE && (
        <div className="mt-3">
          <Pagination totalPages={Math.ceil(data.total / PAGE_SIZE)} />
        </div>
      )}

      <CreateAdminDialog
        show={creating}
        onClose={() => setCreating(false)}
        onCreated={(user) => {
          setCreating(false);
          toast.success(t.done.create);
          navigate(`/admin/nguoi-dung/${user.id}`);
        }}
      />
    </>
  );
}
