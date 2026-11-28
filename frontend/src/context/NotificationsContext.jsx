import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { getUnreadCount, markAllNotificationsRead, markNotificationRead, markNotificationsRead } from '../api/notificationsApi';
import useAuth from '../hooks/useAuth';
import useToast from '../hooks/useToast';
import vi from '../i18n/vi';
import { NotificationContext } from './notification-context';

const POLL_MS = 30_000;

/**
 * Phần tử gốc của router: cung cấp trạng thái thông báo cho chuông ở mọi layout và trang /thong-bao.
 * - Số chưa đọc: GET /notifications/unread-count mỗi 30 giây khi tab đang hiển thị (dừng khi document.hidden),
 *   gọi ngay khi tab được mở lại.
 * - Thông báo quan trọng mới đến trong lúc đang dùng (lời mời PV, đề nghị, đơn mới…) → Toast có nút "Xem".
 *   Lần gọi đầu chỉ ghi mốc (không hiện Toast cho thông báo có từ trước).
 */
export default function NotificationsRoot() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const enabled = Boolean(user);
  const [count, setCount] = useState(user?.unreadNotifications ?? 0);
  const [tick, setTick] = useState(0); // tăng khi trạng thái đọc thay đổi → danh sách đang mở tải lại
  const baseline = useRef(null); // id thông báo quan trọng mới nhất đã biết
  const inFlight = useRef(false);
  const countRef = useRef(count);
  countRef.current = count;

  const open = useCallback(
    async (n) => {
      if (n && !n.isRead) {
        try {
          const r = await markNotificationRead(n.id);
          setCount(r.unreadCount);
          setTick((x) => x + 1);
        } catch {
          /* vẫn chuyển trang */
        }
      }
      if (n?.linkUrl) navigate(n.linkUrl);
    },
    [navigate],
  );
  const openRef = useRef(open);
  openRef.current = open;

  const refresh = useCallback(async () => {
    if (!enabled || inFlight.current) return;
    inFlight.current = true;
    try {
      const r = await getUnreadCount(baseline.current || undefined);
      if (r.count !== countRef.current) setTick((x) => x + 1);
      setCount(r.count);
      const latest = r.latestImportant;
      if (baseline.current === null) {
        baseline.current = latest?.id ?? 0;
      } else if (latest && latest.id > baseline.current) {
        baseline.current = latest.id;
        toast.info(latest.title, {
          action: latest.linkUrl ? { label: vi.notifications.view, onClick: () => openRef.current({ ...latest, isRead: false }) } : undefined,
          delay: 10_000,
        });
      }
    } catch {
      /* lỗi mạng tạm thời: thử lại ở lượt sau */
    } finally {
      inFlight.current = false;
    }
  }, [enabled, toast]);

  // Đổi người dùng / đăng xuất → đặt lại
  useEffect(() => {
    baseline.current = null;
    setCount(user?.unreadNotifications ?? 0);
  }, [user?.id, user?.unreadNotifications]);

  // Hỏi số chưa đọc định kỳ khi tab hiển thị
  useEffect(() => {
    if (!enabled) return undefined;
    let timer = null;
    const start = () => {
      if (timer || document.hidden) return;
      timer = setInterval(refresh, POLL_MS);
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (document.hidden) stop();
      else {
        refresh();
        start();
      }
    };
    refresh();
    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, refresh]);

  const markRead = useCallback(async (n) => {
    if (n.isRead) return;
    const r = await markNotificationRead(n.id);
    setCount(r.unreadCount);
    setTick((x) => x + 1);
  }, []);

  const markMany = useCallback(async (ids) => {
    const r = await markNotificationsRead(ids);
    setCount(r.unreadCount);
    setTick((x) => x + 1);
    return r.updated;
  }, []);

  const markAll = useCallback(async () => {
    await markAllNotificationsRead();
    setCount(0);
    setTick((x) => x + 1);
  }, []);

  const value = useMemo(() => ({ enabled, count, refresh, markRead, markMany, markAll, open, tick }), [enabled, count, refresh, markRead, markMany, markAll, open, tick]);

  return (
    <NotificationContext.Provider value={value}>
      <Outlet />
    </NotificationContext.Provider>
  );
}
