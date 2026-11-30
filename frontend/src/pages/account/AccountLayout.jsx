import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import PageHeader from '../../components/common/PageHeader';
import vi from '../../i18n/vi';
import './Account.css';

const t = vi.account;

/** Các mục cài đặt theo khu vực; `to` tính từ basePath */
const ITEMS = [
  { key: 'security', to: 'bao-mat', icon: 'bi-shield-lock' },
  { key: 'contact', to: 'lien-he', icon: 'bi-telephone' },
  { key: 'privacy', to: 'rieng-tu', icon: 'bi-eye', studentOnly: true },
  { key: 'views', to: 'luot-xem-ho-so', icon: 'bi-person-lines-fill', studentOnly: true },
  { key: 'sessions', to: 'phien-dang-nhap', icon: 'bi-laptop' },
  { key: 'notifications', to: 'thong-bao', icon: 'bi-bell' },
];

const AREAS = {
  student: { base: '/sinh-vien/tai-khoan', title: t.title, reports: '/sinh-vien/bao-cao' },
  employer: { base: '/ntd/cai-dat', title: t.settings, reports: '/ntd/bao-cao' },
};

/**
 * Khung trang tài khoản.
 * - ≥ 992px: danh sách mục bên trái, nội dung bên phải.
 * - < 992px: danh sách là trang riêng, bấm vào mở trang con (có nút quay lại).
 * @param {{ area: 'student'|'employer' }} props
 */
export default function AccountLayout({ area }) {
  const { pathname } = useLocation();
  const { base, title, reports } = AREAS[area];
  const items = ITEMS.filter((item) => area === 'student' || !item.studentOnly).map((item) => ({ ...item, to: `${base}/${item.to}` }));
  const isIndex = pathname.replace(/\/$/, '') === base;
  const links = [...items, { key: 'reports', to: reports, icon: 'bi-flag' }];

  const menu = (
    <nav aria-label={t.menuLabel}>
      <div className="list-group account-menu">
        {links.map((item) => (
          <NavLink key={item.key} to={item.to} className="list-group-item list-group-item-action d-flex align-items-center gap-3">
            <i className={`bi ${item.icon}`} aria-hidden="true" />
            <span className="flex-grow-1 min-w-0">
              <span className="d-block">{t.items[item.key].label}</span>
              <span className="d-block small account-menu-text">{t.items[item.key].text}</span>
            </span>
            <i className="bi bi-chevron-right small d-lg-none" aria-hidden="true" />
          </NavLink>
        ))}
      </div>
    </nav>
  );

  // Ẩn / hiện bằng CSS (không đổi cây component) để đổi kích thước cửa sổ không làm mất nội dung đang nhập
  return (
    <div className="row g-4">
      <div className={`col-lg-4 col-xl-3 ${isIndex ? '' : 'd-none d-lg-block'}`}>
        {isIndex ? <PageHeader title={title} /> : <p className="h5 fw-bold mb-3">{title}</p>}
        {menu}
      </div>
      <div className={`col-lg-8 col-xl-9 ${isIndex ? 'd-none d-lg-block' : ''}`}>
        <Link to={base} className="btn btn-sm btn-link px-0 mb-2 d-lg-none">
          <i className="bi bi-chevron-left me-1" aria-hidden="true" />
          {t.back}
        </Link>
        <Outlet />
      </div>
    </div>
  );
}
