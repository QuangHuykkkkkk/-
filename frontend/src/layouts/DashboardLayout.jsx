import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { STORAGE_KEYS } from '../config';
import useMediaQuery from '../hooks/useMediaQuery';
import usePolling from '../hooks/usePolling';
import useTooltip from '../hooks/useTooltip';
import vi from '../i18n/vi';
import { disposeOverlay, Offcanvas } from '../utils/bootstrap';
import { refreshQueueCounts, useQueueCounts } from '../utils/queueCounts';
import Brand from './Brand';
import NotificationBell from '../components/notifications/NotificationBell';
import UserMenu from './UserMenu';
import './DashboardLayout.css';

/** Badge Admin tự cập nhật mỗi phút khi tab đang hiển thị */
const COUNTS_MS = 60_000;

const readCollapsed = () => {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.sidebarCollapsed) === '1';
  } catch {
    return false;
  }
};

/** Một mục sidebar; khi thu gọn thì hiện Tooltip với tên mục. */
function SidebarItem({ item, showTooltip }) {
  const ref = useTooltip(item.label, { enabled: showTooltip, placement: 'right' });
  return (
    <li className="nav-item">
      <NavLink ref={ref} to={item.to} end={item.end} className="sidebar-link">
        <i className={`bi ${item.icon}`} aria-hidden="true" />
        <span className="sidebar-label">{item.label}</span>
        {item.badge > 0 && (
          <span className="badge rounded-pill bg-danger sidebar-badge">
            {item.badge}
            <span className="visually-hidden"> {vi.dashboard.pendingItems}</span>
          </span>
        )}
      </NavLink>
    </li>
  );
}

/**
 * Bố cục khu NTD và Admin: sidebar trái (thu gọn được) + topbar.
 * < 992px: sidebar ẩn, mở bằng nút ☰ dạng Offcanvas (offcanvas-lg).
 *
 * @param {object} props
 * @param {{ to: string, label: string, icon: string, end?: boolean, badgeKey?: string }[]} props.menu
 * @param {string} props.areaTitle  Tên khu vực (mục đầu breadcrumb)
 * @param {string} props.homePath   Trang chủ khu vực
 */
export default function DashboardLayout({ menu: baseMenu, areaTitle, homePath }) {
  const isAdmin = homePath === '/admin';
  const counts = useQueueCounts();
  useEffect(() => {
    if (isAdmin) refreshQueueCounts();
  }, [isAdmin]);
  usePolling(refreshQueueCounts, COUNTS_MS, isAdmin);
  const menu = useMemo(
    () => baseMenu.map((item) => (item.badgeKey ? { ...item, badge: counts?.[item.badgeKey] ?? 0 } : item)),
    [baseMenu, counts],
  );

  const location = useLocation();
  const isDesktop = useMediaQuery('(min-width: 992px)');
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const sidebarRef = useRef(null);
  const instanceRef = useRef(null);
  const sidebarId = `dashboard-sidebar-${useId().replace(/:/g, '')}`;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.sidebarCollapsed, collapsed ? '1' : '0');
    } catch {
      /* trình duyệt chặn localStorage: bỏ qua */
    }
  }, [collapsed]);

  useEffect(() => {
    const element = sidebarRef.current;
    const instance = Offcanvas.getOrCreateInstance(element);
    instanceRef.current = instance;
    return () => disposeOverlay(instance, element);
  }, []);

  useEffect(() => {
    instanceRef.current?.hide();
  }, [location.pathname]);

  const current = useMemo(() => {
    const matches = menu.filter((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    );
    return matches.sort((a, b) => b.to.length - a.to.length)[0];
  }, [menu, location.pathname]);

  const isCollapsed = collapsed && isDesktop;

  return (
    <div className={`dashboard ${isCollapsed ? 'is-collapsed' : ''}`}>
      <a href="#main" className="visually-hidden-focusable position-absolute top-0 start-0 p-2 bg-body z-3">
        {vi.common.skipToContent}
      </a>

      <aside
        ref={sidebarRef}
        id={sidebarId}
        className="offcanvas-lg offcanvas-start dashboard-sidebar"
        tabIndex={-1}
        aria-labelledby={`${sidebarId}-title`}
      >
        <div className="sidebar-inner">
          <div className="sidebar-brand justify-content-between">
            <Brand to={isAdmin ? homePath : '/'} iconOnly={isCollapsed} />
            <h2 id={`${sidebarId}-title`} className="visually-hidden">
              {areaTitle}
            </h2>
            <button
              type="button"
              className="btn-close d-lg-none"
              aria-label={vi.common.closeMenu}
              onClick={() => instanceRef.current?.hide()}
            />
          </div>
          <nav className="sidebar-nav" aria-label={areaTitle}>
            <ul className="nav flex-column gap-1">
              {menu.map((item) => (
                <SidebarItem key={item.to} item={item} showTooltip={isCollapsed} />
              ))}
            </ul>
          </nav>
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <button
            type="button"
            className="btn btn-link text-body icon-btn d-lg-none"
            aria-controls={sidebarId}
            aria-label={vi.common.openMenu}
            onClick={() => instanceRef.current?.show()}
          >
            <i className="bi bi-list fs-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn-link text-body icon-btn d-none d-lg-inline-flex"
            aria-pressed={collapsed}
            aria-label={collapsed ? vi.dashboard.expandSidebar : vi.dashboard.collapseSidebar}
            onClick={() => setCollapsed((value) => !value)}
          >
            <i className={`bi ${collapsed ? 'bi-layout-sidebar' : 'bi-layout-sidebar-inset'} fs-5`} aria-hidden="true" />
          </button>

          <nav aria-label={vi.common.breadcrumb} className="min-w-0 flex-grow-1">
            <ol className="breadcrumb small">
              {current && current.to !== homePath ? (
                <>
                  <li className="breadcrumb-item d-none d-sm-block">
                    <Link to={homePath}>{areaTitle}</Link>
                  </li>
                  <li className="breadcrumb-item active text-truncate" aria-current="page">
                    {current.label}
                  </li>
                </>
              ) : (
                <li className="breadcrumb-item active" aria-current="page">
                  {areaTitle}
                </li>
              )}
            </ol>
          </nav>

          <NotificationBell />
          <UserMenu
            items={[
              { to: isAdmin ? '/admin/tai-khoan' : '/ntd/cai-dat', label: vi.dashboard.account, icon: 'bi-person-gear' },
              ...(isAdmin ? [] : [{ to: '/ntd/cai-dat/thong-bao', label: vi.notificationSettings.title, icon: 'bi-bell' }]),
            ]}
          />
        </header>

        <main id="main" className="flex-grow-1 p-3 p-lg-4" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
