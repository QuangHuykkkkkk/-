import { Link } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import vi from '../i18n/vi';
import { ADMIN_MENU, EMPLOYER_MENU, STUDENT_ACCOUNT_MENU } from '../layouts/menus';

const MENUS = { student: STUDENT_ACCOUNT_MENU, employer: EMPLOYER_MENU, admin: ADMIN_MENU };

/** Trang chào tạm thời của từng khu vực: "Xin chào, <tên>" + lối tắt tới các mục menu. */
export default function WelcomePage() {
  const { user } = useAuth();
  const name = user.displayName || user.email;
  useDocumentTitle(vi.welcome.hello(name));
  const shortcuts = (MENUS[user.role] ?? []).filter((item) => !item.end);

  return (
    <>
      <PageHeader title={vi.welcome.hello(name)} subtitle={vi.welcome[user.role]} />
      <div className="row row-cols-1 row-cols-sm-2 row-cols-xl-4 g-3">
        {shortcuts.map((item) => (
          <div className="col" key={item.to}>
            <div className="card h-100">
              <div className="card-body d-flex align-items-center gap-3">
                <span className="role-shortcut-icon text-primary-emphasis fs-4" aria-hidden="true">
                  <i className={`bi ${item.icon}`} />
                </span>
                <Link to={item.to} className="stretched-link fw-semibold text-body text-decoration-none">
                  {item.label}
                </Link>
                {item.badge > 0 && <span className="badge rounded-pill bg-danger ms-auto">{item.badge}</span>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
