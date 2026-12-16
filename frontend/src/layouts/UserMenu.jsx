import { Link } from 'react-router-dom';
import { ROLE_HOME } from '../config';
import useAuth from '../hooks/useAuth';
import useLogout from '../hooks/useLogout';
import vi from '../i18n/vi';
import { getInitials } from '../utils/format';

/**
 * Dropdown avatar: tên, vai trò, các mục menu, Đăng xuất.
 * @param {object} props
 * @param {{ to: string, label: string, icon: string }[]} [props.items]  Mặc định: lối vào khu vực của vai trò (NTD: "Trang quản lý")
 */
export default function UserMenu({ items }) {
  const { user } = useAuth();
  const handleLogout = useLogout();
  if (!user) return null;

  const menuItems = items ?? [{ to: ROLE_HOME[user.role] ?? '/', label: vi.common.areaLink[user.role] ?? vi.common.myArea, icon: 'bi-grid' }];
  const name = user.displayName || user.email;

  return (
    <div className="dropdown">
      <button
        type="button"
        className="btn btn-link text-body text-decoration-none d-flex align-items-center gap-2 dropdown-toggle px-1"
        data-bs-toggle="dropdown"
        aria-expanded="false"
        aria-label={`${vi.common.accountMenu}: ${name}`}
      >
        <span className="avatar-initials" aria-hidden="true">
          {getInitials(name)}
        </span>
        <span className="d-none d-lg-inline text-truncate" style={{ maxWidth: 160 }}>
          {name}
        </span>
      </button>
      <ul className="dropdown-menu dropdown-menu-end shadow">
        <li className="px-3 py-2">
          <div className="fw-semibold text-truncate" style={{ maxWidth: 220 }}>
            {name}
          </div>
          <div className="small text-body-secondary">{vi.roles[user.role]}</div>
        </li>
        <li>
          <hr className="dropdown-divider" />
        </li>
        {menuItems.map((item) => (
          <li key={item.to}>
            <Link className="dropdown-item d-flex align-items-center gap-2" to={item.to}>
              <i className={`bi ${item.icon}`} aria-hidden="true" />
              {item.label}
              {item.badge > 0 && (
                <span className="badge rounded-pill text-bg-primary ms-auto">
                  {item.badge}
                  <span className="visually-hidden"> {vi.applications.unseenLabel}</span>
                </span>
              )}
            </Link>
          </li>
        ))}
        <li>
          <hr className="dropdown-divider" />
        </li>
        <li>
          <button type="button" className="dropdown-item d-flex align-items-center gap-2" onClick={handleLogout}>
            <i className="bi bi-box-arrow-right" aria-hidden="true" />
            {vi.common.logout}
          </button>
        </li>
      </ul>
    </div>
  );
}
