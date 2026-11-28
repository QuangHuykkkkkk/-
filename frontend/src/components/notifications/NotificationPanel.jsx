import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listNotifications } from '../../api/notificationsApi';
import useAuth from '../../hooks/useAuth';
import useNotifications from '../../hooks/useNotifications';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import NotificationItem from './NotificationItem';

const t = vi.notifications;
const SETTINGS_PATH = { student: '/sinh-vien/tai-khoan/thong-bao', employer: '/ntd/cai-dat/thong-bao' };

/**
 * Nội dung chuông: "Thông báo" + "Đánh dấu tất cả đã đọc", tab Tất cả · Chưa đọc, 10 thông báo mới nhất, "Xem tất cả".
 * @param {{ active: boolean, onClose: () => void, titleId: string, showTitle?: boolean }} props
 */
export default function NotificationPanel({ active, onClose, titleId, showTitle = true }) {
  const { user } = useAuth();
  const toast = useToast();
  const { count, open, markRead, markAll, tick } = useNotifications();
  const [tab, setTab] = useState('all');
  const [state, setState] = useState({ items: null, error: false });

  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    listNotifications({ filter: tab, page: 1, pageSize: 10 })
      .then((r) => alive && setState({ items: r.items, error: false }))
      .catch(() => alive && setState((s) => ({ items: s.items, error: true })));
    return () => {
      alive = false;
    };
  }, [active, tab, tick]);

  const onOpen = (n) => {
    onClose();
    open(n);
  };
  const onMarkRead = (n) => markRead(n).catch(() => toast.error(vi.errors.generic));
  const onMarkAll = () =>
    markAll()
      .then(() => toast.success(t.markedAll))
      .catch(() => toast.error(vi.errors.generic));

  let body;
  if (state.error && !state.items) {
    body = <div className="alert alert-danger m-3 small">{t.loadError}</div>;
  } else if (!state.items) {
    body = (
      <div className="placeholder-glow p-3" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        {[0, 1, 2].map((i) => (
          <span key={i} className="placeholder w-100 rounded d-block mb-2" style={{ height: 48 }} />
        ))}
      </div>
    );
  } else if (!state.items.length) {
    body = (
      <div className="text-center text-body-secondary p-4">
        <i className="bi bi-bell-slash fs-2 d-block mb-2" aria-hidden="true" />
        {tab === 'unread' ? t.emptyUnread : t.empty}
      </div>
    );
  } else {
    body = (
      <ul className="notification-list">
        {state.items.map((n) => (
          <NotificationItem key={n.id} item={n} onOpen={onOpen} onMarkRead={onMarkRead} />
        ))}
      </ul>
    );
  }

  return (
    <>
      <div className="d-flex align-items-center gap-2 px-3 pt-3 pb-2">
        {showTitle && (
          <h2 id={titleId} className="h6 fw-bold mb-0 me-auto">
            {t.title}
          </h2>
        )}
        <button type="button" className={`btn btn-link btn-sm p-0 ${showTitle ? '' : 'me-auto'}`} onClick={onMarkAll} disabled={count === 0}>
          {t.markAll}
        </button>
        {SETTINGS_PATH[user?.role] && (
          <Link to={SETTINGS_PATH[user.role]} className="btn btn-sm btn-link text-body-secondary p-0" onClick={onClose} aria-label={t.settings} title={t.settings}>
            <i className="bi bi-gear" aria-hidden="true" />
          </Link>
        )}
      </div>
      <ul className="nav nav-underline px-3 border-bottom" role="tablist" aria-label={t.tabsLabel}>
        {['all', 'unread'].map((key) => (
          <li key={key} className="nav-item" role="presentation">
            <button
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`nav-link py-2 ${tab === key ? 'active' : ''}`}
              onClick={() => {
                setTab(key);
                setState({ items: null, error: false });
              }}
            >
              {t.tabs[key]}
              {key === 'unread' && count > 0 && <span className="badge rounded-pill text-bg-danger ms-1">{count > 9 ? '9+' : count}</span>}
            </button>
          </li>
        ))}
      </ul>
      <div className="notification-scroll" role="tabpanel">
        {body}
      </div>
      <div className="border-top text-center py-2 notification-footer">
        <Link to="/thong-bao" className="small fw-semibold" onClick={onClose}>
          {t.viewAll}
        </Link>
      </div>
    </>
  );
}
