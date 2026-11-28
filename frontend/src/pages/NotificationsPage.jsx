import { useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listNotifications } from '../api/notificationsApi';
import EmptyState from '../components/common/EmptyState';
import NotificationItem from '../components/notifications/NotificationItem';
import { GROUPS } from '../components/notifications/notificationMeta';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useNotifications from '../hooks/useNotifications';
import useToast from '../hooks/useToast';
import vi from '../i18n/vi';
import { addDaysKey, startOfWeekKey, vnDateKey } from '../utils/format';
import '../components/notifications/Notifications.css';

const t = vi.notifications;
const PAGE_SIZE = 20;
const DAY_ORDER = ['today', 'yesterday', 'week', 'older'];

/** Nhóm ngày theo giờ Việt Nam: Hôm nay / Hôm qua / Tuần này / Cũ hơn */
const dayGroupOf = (iso, todayKey) => {
  const key = vnDateKey(iso);
  if (key === todayKey) return 'today';
  if (key === addDaysKey(todayKey, -1)) return 'yesterday';
  if (key >= startOfWeekKey(todayKey)) return 'week';
  return 'older';
};

/** Trung tâm thông báo: /thong-bao (?loc=chua-doc&nhom=interviews) */
export default function NotificationsPage() {
  useDocumentTitle(t.title);
  const baseId = useId();
  const toast = useToast();
  const { count, open, markRead, markMany, markAll, tick } = useNotifications();
  const [params, setParams] = useSearchParams();
  const filter = params.get('loc') === 'chua-doc' ? 'unread' : 'all';
  const group = GROUPS.includes(params.get('nhom')) ? params.get('nhom') : '';
  const [state, setState] = useState({ items: null, page: 1, hasMore: false, error: null, loadingMore: false });
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const pagesLoaded = useRef(1);

  // Tải lại từ đầu khi đổi bộ lọc; khi trạng thái đọc đổi ở nơi khác (tick) → tải lại đủ số trang đang xem
  useEffect(() => {
    let alive = true;
    const pages = pagesLoaded.current;
    listNotifications({ filter, group: group || undefined, page: 1, pageSize: PAGE_SIZE * pages })
      .then((r) => alive && setState({ items: r.items, page: pages, hasMore: r.hasMore, error: null, loadingMore: false }))
      .catch((error) => alive && setState((s) => ({ ...s, error })));
    return () => {
      alive = false;
    };
  }, [filter, group, tick]);

  const setFilter = (patch) => {
    pagesLoaded.current = 1;
    setSelected([]);
    setState((s) => ({ ...s, items: null }));
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
      return next;
    });
  };

  const loadMore = async () => {
    setState((s) => ({ ...s, loadingMore: true }));
    try {
      const page = state.page + 1;
      const r = await listNotifications({ filter, group: group || undefined, page, pageSize: PAGE_SIZE });
      pagesLoaded.current = page;
      setState((s) => ({ ...s, items: [...s.items, ...r.items.filter((n) => !s.items.some((x) => x.id === n.id))], page, hasMore: r.hasMore, loadingMore: false }));
    } catch {
      setState((s) => ({ ...s, loadingMore: false }));
      toast.error(t.loadError);
    }
  };

  const items = state.items ?? [];
  const unreadShown = items.filter((n) => !n.isRead);
  const allChecked = unreadShown.length > 0 && unreadShown.every((n) => selected.includes(n.id));

  const markSelected = async () => {
    if (busy || !selected.length) return;
    setBusy(true);
    try {
      const updated = await markMany(selected);
      toast.success(t.markedSelected(updated));
      setSelected([]);
    } catch {
      toast.error(vi.errors.generic);
    } finally {
      setBusy(false);
    }
  };

  const todayKey = vnDateKey(new Date());
  const byDay = DAY_ORDER.map((d) => [d, items.filter((n) => dayGroupOf(n.createdAt, todayKey) === d)]).filter(([, list]) => list.length);

  let body;
  if (state.error && !state.items) {
    body = <div className="alert alert-danger">{t.loadError}</div>;
  } else if (!state.items) {
    body = (
      <div className="placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="placeholder w-100 rounded d-block mb-2" style={{ height: 64 }} />
        ))}
      </div>
    );
  } else if (!items.length) {
    body = <EmptyState icon="bi-bell-slash" title={filter === 'unread' ? t.emptyUnread : t.empty} description={t.emptyText} />;
  } else {
    body = (
      <>
        {byDay.map(([day, list]) => (
          <section key={day} className="notification-day" aria-labelledby={`${baseId}-${day}`}>
            <h2 id={`${baseId}-${day}`} className="h6 fw-bold text-uppercase text-body-secondary mb-2">
              {t.days[day]}
            </h2>
            <ul className="notification-list card">
              {list.map((n) => (
                <NotificationItem
                  key={n.id}
                  item={n}
                  full
                  onOpen={open}
                  onMarkRead={(x) => markRead(x).catch(() => toast.error(vi.errors.generic))}
                  leading={
                    <input
                      type="checkbox"
                      className="form-check-input"
                      aria-label={t.selectOne(n.title)}
                      disabled={n.isRead}
                      checked={selected.includes(n.id)}
                      onChange={() => setSelected((s) => (s.includes(n.id) ? s.filter((x) => x !== n.id) : [...s, n.id]))}
                    />
                  }
                />
              ))}
            </ul>
          </section>
        ))}
        {state.hasMore && (
          <div className="text-center mt-3">
            <button type="button" className="btn btn-outline-primary" onClick={loadMore} disabled={state.loadingMore}>
              {state.loadingMore && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
              {t.loadMore}
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="notification-page mx-auto py-4" style={{ maxWidth: 52 * 16 }}>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
        <h1 className="h3 fw-bold mb-0 me-auto">{t.title}</h1>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          disabled={count === 0}
          onClick={() =>
            markAll()
              .then(() => toast.success(t.markedAll))
              .catch(() => toast.error(vi.errors.generic))
          }
        >
          <i className="bi bi-check2-all me-1" aria-hidden="true" />
          {t.markAll}
        </button>
      </div>
      <p className="text-body-secondary">{t.pageSubtitle}</p>

      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <div className="btn-group btn-group-sm" role="group" aria-label={t.tabsLabel}>
          {['all', 'unread'].map((key) => (
            <button
              key={key}
              type="button"
              className={`btn ${filter === key ? 'btn-primary' : 'btn-outline-primary'}`}
              aria-pressed={filter === key}
              onClick={() => setFilter({ loc: key === 'unread' ? 'chua-doc' : '' })}
            >
              {t.tabs[key]}
              {key === 'unread' && count > 0 && <span className="badge rounded-pill text-bg-danger ms-1">{count > 9 ? '9+' : count}</span>}
            </button>
          ))}
        </div>
        <label htmlFor={`${baseId}-group`} className="visually-hidden">
          {t.groupsLabel}
        </label>
        <select id={`${baseId}-group`} className="form-select form-select-sm w-auto" value={group} onChange={(e) => setFilter({ nhom: e.target.value })}>
          <option value="">{t.allGroups}</option>
          {GROUPS.map((g) => (
            <option key={g} value={g}>
              {t.groups[g]}
            </option>
          ))}
        </select>
      </div>

      {unreadShown.length > 0 && (
        <div className="d-flex flex-wrap align-items-center gap-2 mb-3 small">
          <div className="form-check mb-0">
            <input
              id={`${baseId}-all`}
              type="checkbox"
              className="form-check-input"
              checked={allChecked}
              onChange={() => setSelected(allChecked ? [] : unreadShown.map((n) => n.id))}
            />
            <label htmlFor={`${baseId}-all`} className="form-check-label">
              {t.selectAll}
            </label>
          </div>
          {selected.length > 0 && (
            <button type="button" className="btn btn-sm btn-primary ms-auto" onClick={markSelected} disabled={busy}>
              {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
              <i className="bi bi-check2 me-1" aria-hidden="true" />
              {t.markSelected(selected.length)}
            </button>
          )}
        </div>
      )}

      {body}
    </div>
  );
}
