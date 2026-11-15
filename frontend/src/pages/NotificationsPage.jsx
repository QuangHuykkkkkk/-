import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as notificationApi from '../api/notificationApi';
import EmptyState from '../components/common/EmptyState';
import PageHeader from '../components/common/PageHeader';
import Pagination from '../components/common/Pagination';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import vi from '../i18n/vi';
import { timeAgo } from '../utils/format';
import ApiErrorAlert from './auth/ApiErrorAlert';

const t = vi.notificationsPage;
const PAGE_SIZE = 20;

/** Thông báo của người dùng (mọi vai trò). */
export default function NotificationsPage() {
  useDocumentTitle(t.title);
  const navigate = useNavigate();
  const { user, setUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const unreadOnly = searchParams.get('loc') === 'chua-doc';
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const syncBadge = useCallback((unread) => setUser?.((prev) => (prev ? { ...prev, unreadNotifications: unread } : prev)), [setUser]);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await notificationApi.listNotifications({ unread: unreadOnly || undefined, page, pageSize: PAGE_SIZE });
      setState({ loading: false, error: null, data });
      syncBadge(data.unread);
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, [unreadOnly, page, syncBadge]);

  useEffect(() => {
    load();
  }, [load]);

  const open = async (n) => {
    if (!n.isRead) {
      const { unread } = await notificationApi.markRead(n.id).catch(() => ({ unread: user.unreadNotifications }));
      syncBadge(unread);
    }
    if (n.link) navigate(n.link);
    else load();
  };

  const markAll = async () => {
    await notificationApi.markAllRead();
    syncBadge(0);
    load();
  };

  const data = state.data;
  return (
    <div className="app-container py-4" style={{ maxWidth: 820 }}>
      <PageHeader
        title={t.title}
        actions={
          data?.unread > 0 && (
            <button type="button" className="btn btn-outline-primary btn-sm" onClick={markAll}>
              <i className="bi bi-check2-all me-1" aria-hidden="true" />
              {t.markAll}
            </button>
          )
        }
      />
      <ul className="nav nav-pills gap-1 mb-3">
        {[
          ['all', t.all],
          ['unread', t.unread],
        ].map(([key, label]) => (
          <li className="nav-item" key={key}>
            <button
              type="button"
              className={`nav-link ${(key === 'unread') === unreadOnly ? 'active' : ''}`}
              onClick={() => setSearchParams(key === 'unread' ? { loc: 'chua-doc' } : {})}
            >
              {label}
              {key === 'unread' && data?.unread > 0 && <span className="badge text-bg-danger ms-2">{data.unread}</span>}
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
      {data && data.items.length === 0 && <EmptyState icon="bi-bell" title={t.emptyTitle} description={t.emptyText} />}

      {data && data.items.length > 0 && (
        <div className="list-group">
          {data.items.map((n) => (
            <button
              key={n.id}
              type="button"
              className={`list-group-item list-group-item-action d-flex gap-3 text-start ${n.isRead ? '' : 'bg-primary-subtle'}`}
              onClick={() => open(n)}
            >
              <span className={`mt-1 flex-shrink-0 rounded-circle ${n.isRead ? '' : 'bg-primary'}`} style={{ width: 8, height: 8 }} aria-hidden="true" />
              <span className="flex-grow-1">
                <span className={`d-block ${n.isRead ? '' : 'fw-semibold'}`}>{n.title}</span>
                {n.content && <span className="d-block small text-body-secondary">{n.content}</span>}
                <span className="d-block small text-body-tertiary">{timeAgo(n.createdAt)}</span>
              </span>
              {n.link && <i className="bi bi-chevron-right text-body-tertiary align-self-center" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}

      {data && data.total > PAGE_SIZE && (
        <div className="mt-3">
          <Pagination totalPages={Math.ceil(data.total / PAGE_SIZE)} />
        </div>
      )}
    </div>
  );
}
