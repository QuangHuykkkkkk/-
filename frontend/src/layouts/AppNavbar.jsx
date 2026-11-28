import { useEffect, useId, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { APP_NAME, ROLE_HOME } from '../config';
import useAuth from '../hooks/useAuth';
import useStudent from '../hooks/useStudent';
import vi from '../i18n/vi';
import { disposeOverlay, Offcanvas } from '../utils/bootstrap';
import { getInitials } from '../utils/format';
import Brand from './Brand';
import { STUDENT_ACCOUNT_MENU } from './menus';
import useLogout from '../hooks/useLogout';
import NotificationBell from '../components/notifications/NotificationBell';
import UserMenu from './UserMenu';

const NAV_LINKS = [
  { to: '/viec-lam', label: vi.nav.findJobs },
  { to: '/nha-tuyen-dung', label: vi.nav.employers },
  { to: '/danh-cho-nha-tuyen-dung', label: vi.nav.forEmployers },
];

/**
 * Navbar dùng chung cho PublicLayout và StudentLayout.
 * < 768px: thu gọn còn logo + nút ☰ mở Offcanvas bên phải.
 *
 * @param {object} props
 * @param {{ to: string, label: string, icon: string }[]} [props.accountMenu]  Mục trong dropdown avatar
 */
export default function AppNavbar({ accountMenu }) {
  const { user } = useAuth();
  const { overview } = useStudent();
  // Sinh viên: menu khu sinh viên ở cả trang công khai; badge lấy từ số liệu tổng quan
  const menuSource = accountMenu ?? (user?.role === 'student' ? STUDENT_ACCOUNT_MENU : undefined);
  const menu = menuSource?.map((item) => (item.badgeKey ? { ...item, badge: overview?.[item.badgeKey] || 0 } : item));
  const location = useLocation();
  const handleLogout = useLogout();
  const offcanvasRef = useRef(null);
  const instanceRef = useRef(null);
  const offcanvasId = `nav-offcanvas-${useId().replace(/:/g, '')}`;

  useEffect(() => {
    const element = offcanvasRef.current;
    const instance = Offcanvas.getOrCreateInstance(element);
    instanceRef.current = instance;
    return () => disposeOverlay(instance, element);
  }, []);

  // Đóng menu điện thoại sau khi chuyển trang
  useEffect(() => {
    instanceRef.current?.hide();
  }, [location.pathname]);

  const mobileItems = user
    ? (menu ?? [{ to: ROLE_HOME[user.role] ?? '/', label: vi.common.myArea, icon: 'bi-grid' }])
    : [];
  const name = user?.displayName || user?.email;

  return (
    <header>
      <nav className="navbar navbar-expand-md sticky-top bg-body border-bottom" aria-label={vi.common.mainNav}>
        <div className="app-container d-flex align-items-center">
          <Brand className="navbar-brand me-0" />

          {user && <NotificationBell className="ms-auto d-md-none" />}

          <button
            type="button"
            className={`navbar-toggler border-0 icon-btn ${user ? '' : 'ms-auto'}`}
            aria-controls={offcanvasId}
            aria-label={vi.common.openMenu}
            onClick={() => instanceRef.current?.show()}
          >
            <span className="navbar-toggler-icon" />
          </button>

          <div
            ref={offcanvasRef}
            className="offcanvas offcanvas-end"
            tabIndex={-1}
            id={offcanvasId}
            aria-labelledby={`${offcanvasId}-title`}
          >
            <div className="offcanvas-header border-bottom">
              <h2 className="offcanvas-title h5 mb-0" id={`${offcanvasId}-title`}>
                {APP_NAME}
              </h2>
              <button
                type="button"
                className="btn-close"
                aria-label={vi.common.closeMenu}
                onClick={() => instanceRef.current?.hide()}
              />
            </div>

            <div className="offcanvas-body flex-grow-1 align-items-md-center">
              <ul className="navbar-nav ms-md-4 me-auto gap-md-1">
                {NAV_LINKS.map((link) => (
                  <li className="nav-item" key={link.to}>
                    <NavLink className="nav-link px-md-3" to={link.to}>
                      {link.label}
                    </NavLink>
                  </li>
                ))}
              </ul>

              {!user && (
                <div className="d-flex flex-column flex-md-row gap-2 mt-3 mt-md-0">
                  <Link
                    className="btn btn-outline-primary"
                    to={`/dang-nhap?next=${encodeURIComponent(location.pathname + location.search)}`}
                  >
                    {vi.common.login}
                  </Link>
                  <Link className="btn btn-primary" to="/dang-ky">
                    {vi.common.register}
                  </Link>
                </div>
              )}

              {user && (
                <>
                  <div className="d-none d-md-flex align-items-center gap-1">
                    <NotificationBell />
                    <UserMenu items={menu} />
                  </div>

                  <div className="d-md-none border-top mt-3 pt-3">
                    <div className="d-flex align-items-center gap-2 mb-2">
                      <span className="avatar-initials" aria-hidden="true">
                        {getInitials(name)}
                      </span>
                      <div className="min-w-0">
                        <div className="fw-semibold text-truncate">{name}</div>
                        <div className="small text-body-secondary">{vi.roles[user.role]}</div>
                      </div>
                    </div>
                    <ul className="nav flex-column">
                      {mobileItems.map((item) => (
                        <li className="nav-item" key={item.to}>
                          <NavLink className="nav-link d-flex align-items-center gap-2 px-0" to={item.to} end={item.end}>
                            <i className={`bi ${item.icon}`} aria-hidden="true" />
                            {item.label}
                            {item.badge > 0 && (
                              <span className="badge rounded-pill text-bg-primary ms-auto">
                                {item.badge}
                                <span className="visually-hidden"> {vi.applications.unseenLabel}</span>
                              </span>
                            )}
                          </NavLink>
                        </li>
                      ))}
                      <li className="nav-item">
                        <button
                          type="button"
                          className="nav-link d-flex align-items-center gap-2 px-0 text-danger-emphasis"
                          onClick={handleLogout}
                        >
                          <i className="bi bi-box-arrow-right" aria-hidden="true" />
                          {vi.common.logout}
                        </button>
                      </li>
                    </ul>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}
