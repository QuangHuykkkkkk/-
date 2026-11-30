import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { exportUsers, listUsers } from '../../../api/adminUsersApi';
import EmptyState from '../../../components/common/EmptyState';
import LoadError from '../../../components/common/LoadError';
import PageHeader from '../../../components/common/PageHeader';
import Pagination from '../../../components/common/Pagination';
import SkeletonBlocks from '../../../components/common/SkeletonBlocks';
import StatusBadge from '../../../components/common/StatusBadge';
import useDebounce from '../../../hooks/useDebounce';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import useToast from '../../../hooks/useToast';
import useUrlFilters from '../../../hooks/useUrlFilters';
import vi from '../../../i18n/vi';
import { formatDate, formatDateTime, formatNumber, getInitials } from '../../../utils/format';

const t = vi.adminUsers;
const PAGE_SIZE = 20;
const FILTER_KEYS = ['q', 'vai-tro', 'trang-thai', 'xac-minh', 'tu', 'den'];
const VERIFICATIONS = ['not_submitted', 'pending', 'needs_more_info', 'verified', 'rejected'];
const SORTABLE = ['email', 'role', 'status', 'createdAt', 'lastLoginAt'];

export function UserAvatar({ user, size = 36 }) {
  return user.avatarUrl ? (
    <img src={user.avatarUrl} alt="" width={size} height={size} className="rounded-circle object-fit-cover flex-shrink-0" />
  ) : (
    <span className="avatar-initials" aria-hidden="true">
      {getInitials(user.name)}
    </span>
  );
}

/** Tiêu đề cột sắp xếp được: mũi tên chỉ chiều đang dùng */
function SortHeader({ column, sort, onSort }) {
  const active = sort.replace('-', '') === column;
  const desc = sort.startsWith('-');
  let ariaSort = 'none';
  if (active) ariaSort = desc ? 'descending' : 'ascending';
  return (
    <th scope="col" aria-sort={ariaSort} className="text-nowrap">
      <button
        type="button"
        className="btn btn-link p-0 fw-bold text-body text-decoration-none"
        onClick={() => onSort(active && !desc ? `-${column}` : column)}
        title={t.sortBy(t.columns[column].toLowerCase())}
      >
        {t.columns[column]}
        <i className={`bi ms-1 ${active ? (desc ? 'bi-arrow-down' : 'bi-arrow-up') : 'bi-arrow-down-up text-body-secondary'}`} aria-hidden="true" />
      </button>
    </th>
  );
}

/** /admin/nguoi-dung — danh sách người dùng (không có chức năng xoá) */
export default function UsersPage() {
  useDocumentTitle(t.title);
  const id = useId();
  const toast = useToast();
  const { get, set } = useUrlFilters();
  const [search, setSearch] = useState(get('q'));
  const keyword = useDebounce(search.trim(), 300);
  const urlKeyword = get('q');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (keyword !== urlKeyword) set({ q: keyword });
    // Chỉ ghi URL khi từ khoá (đã chờ 300ms) đổi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyword]);

  const role = get('vai-tro');
  const filters = {
    ...(urlKeyword && { q: urlKeyword }),
    ...(role && { role }),
    ...(get('trang-thai') && { status: get('trang-thai') }),
    ...(get('xac-minh') && { verification: get('xac-minh') }),
    ...(get('tu') && { from: get('tu') }),
    ...(get('den') && { to: get('den') }),
    sort: get('sap-xep') || '-createdAt',
  };
  const page = Math.max(Number(get('trang')) || 1, 1);
  const key = JSON.stringify({ ...filters, page });
  const { data, loading, error, reload } = useFetch(() => listUsers({ ...filters, page, pageSize: PAGE_SIZE }), [key]);
  const hasFilters = FILTER_KEYS.some((k) => get(k));

  const clear = () => {
    setSearch('');
    set(Object.fromEntries(FILTER_KEYS.map((k) => [k, ''])));
  };

  const download = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportUsers(filters);
      toast.success(t.exported);
    } catch (err) {
      toast.error(err?.message || vi.errors.generic);
    } finally {
      setExporting(false);
    }
  };

  const select = (param, label, all, options, onChange = (value) => set({ [param]: value })) => (
    <div className="col-6 col-md-4 col-xl-2">
      <label htmlFor={`${id}-${param}`} className="form-label small mb-1">
        {label}
      </label>
      <select id={`${id}-${param}`} className="form-select form-select-sm" value={get(param)} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );

  let body;
  if (error) {
    body = <LoadError message={t.loadError} onRetry={reload} />;
  } else if (!data) {
    body = <SkeletonBlocks heights={[56, 56, 56, 56, 56]} />;
  } else if (!data.items.length) {
    body = (
      <div className="card">
        <EmptyState
          icon="bi-people"
          title={t.empty}
          description={t.emptyText}
          action={
            hasFilters && (
              <button type="button" className="btn btn-outline-primary" onClick={clear}>
                {t.clear}
              </button>
            )
          }
        />
      </div>
    );
  } else {
    body = (
      <>
        <div className={`card mb-3 ${loading ? 'opacity-75' : ''}`}>
          <div className="table-responsive" tabIndex={0} role="region" aria-label={t.title}>
            <table className="table table-hover align-middle mb-0">
              <thead>
                <tr>
                  {Object.keys(t.columns).map((column) =>
                    SORTABLE.includes(column) ? (
                      <SortHeader key={column} column={column} sort={filters.sort} onSort={(value) => set({ 'sap-xep': value })} />
                    ) : (
                      <th key={column} scope="col" className="text-nowrap">
                        {t.columns[column]}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {data.items.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="d-flex align-items-center gap-2" style={{ minWidth: 200, maxWidth: 280 }}>
                        <UserAvatar user={user} />
                        <div className="min-w-0">
                          <div className="fw-semibold text-truncate">{user.name}</div>
                          <div className="small text-body-secondary text-truncate">{user.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="text-nowrap">{vi.roles[user.role]}</td>
                    <td>
                      <StatusBadge domain="account" status={user.status} audience="admin" />
                    </td>
                    <td>{user.verification ? <StatusBadge domain="verification" status={user.verification} audience="admin" /> : '—'}</td>
                    <td className="text-nowrap">{formatDate(user.createdAt)}</td>
                    <td className="text-nowrap">{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : t.never}</td>
                    <td>
                      <Link to={`/admin/nguoi-dung/${user.id}`} className="btn btn-sm btn-outline-primary" aria-label={t.viewUser(user.name)}>
                        {t.view}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <Pagination totalPages={Math.ceil(data.total / PAGE_SIZE)} loading={loading} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t.title}
        subtitle={data ? t.total(formatNumber(data.total)) : undefined}
        actions={
          <button type="button" className="btn btn-outline-secondary" onClick={download} disabled={exporting} title={t.exportHint}>
            {exporting ? (
              <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
            ) : (
              <i className="bi bi-download me-1" aria-hidden="true" />
            )}
            {t.export}
          </button>
        }
      />
      <div className="card mb-3">
        <div className="card-body py-3">
          <div className="row g-2 align-items-end">
            <div className="col-12 col-md-8 col-xl-4">
              <label htmlFor={`${id}-q`} className="form-label small mb-1">
                {t.search}
              </label>
              <input id={`${id}-q`} type="search" className="form-control form-control-sm" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {select('vai-tro', t.role, t.allRoles, Object.entries(vi.roles), (value) =>
              set({ 'vai-tro': value, ...(value !== 'employer' && { 'xac-minh': '' }) }),
            )}
            {select(
              'trang-thai',
              t.status,
              t.allStatuses,
              ['active', 'unverified', 'locked'].map((s) => [s, vi.status.account[s]]),
            )}
            {role === 'employer' &&
              select(
                'xac-minh',
                t.verification,
                t.allVerifications,
                VERIFICATIONS.map((s) => [s, vi.status.verification[s]]),
              )}
            {[
              ['tu', t.from],
              ['den', t.to],
            ].map(([param, label]) => (
              <div className="col-6 col-md-4 col-xl-2" key={param}>
                <label htmlFor={`${id}-${param}`} className="form-label small mb-1">
                  {label}
                </label>
                <input id={`${id}-${param}`} type="date" className="form-control form-control-sm" value={get(param)} onChange={(e) => set({ [param]: e.target.value })} />
              </div>
            ))}
            {hasFilters && (
              <div className="col-auto">
                <button type="button" className="btn btn-sm btn-link" onClick={clear}>
                  {t.clear}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {body}
    </>
  );
}
