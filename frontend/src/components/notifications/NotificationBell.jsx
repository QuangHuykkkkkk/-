import { useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import useMediaQuery from '../../hooks/useMediaQuery';
import useNotifications from '../../hooks/useNotifications';
import vi from '../../i18n/vi';
import OffcanvasPanel from '../common/OffcanvasPanel';
import NotificationPanel from './NotificationPanel';
import './Notifications.css';

const t = vi.notifications;

/**
 * Chuông thông báo (header PublicLayout / StudentLayout và topbar DashboardLayout).
 * Badge số chưa đọc ("9+" khi lớn hơn 9). Bấm → Dropdown rộng 380px; điện thoại → Offcanvas toàn màn hình.
 */
export default function NotificationBell({ className = '' }) {
  const { count } = useNotifications();
  const isPhone = useMediaQuery('(max-width: 767.98px)');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();
  const titleId = useId();
  const location = useLocation();
  const label = count > 0 ? t.bellUnread(count) : t.bell;

  // Chuyển trang → đóng
  useEffect(() => setOpen(false), [location.pathname]);

  // Dropdown: bấm ra ngoài / Esc → đóng, trả focus về chuông
  useEffect(() => {
    if (!open || isPhone) return undefined;
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, isPhone]);

  // Mở dropdown → đưa focus vào bảng
  useEffect(() => {
    if (open && !isPhone) document.getElementById(panelId)?.focus();
  }, [open, isPhone, panelId]);

  return (
    <div ref={wrapRef} className={`position-relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        className="btn btn-link text-body icon-btn notification-bell"
        aria-label={label}
        aria-expanded={open}
        aria-controls={isPhone ? undefined : panelId}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        <i className={`bi ${count > 0 ? 'bi-bell-fill' : 'bi-bell'} fs-5`} aria-hidden="true" />
        {count > 0 && (
          <span className="badge rounded-pill bg-danger" aria-hidden="true">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {!isPhone && open && (
        <div id={panelId} className="notification-dropdown" role="dialog" aria-labelledby={titleId} tabIndex={-1}>
          <NotificationPanel active={open} titleId={titleId} onClose={() => setOpen(false)} />
        </div>
      )}

      {isPhone && (
        <OffcanvasPanel open={open} onClose={() => setOpen(false)} title={t.title} className="notification-sheet">
          <NotificationPanel active={open} titleId={titleId} showTitle={false} onClose={() => setOpen(false)} />
        </OffcanvasPanel>
      )}
    </div>
  );
}
