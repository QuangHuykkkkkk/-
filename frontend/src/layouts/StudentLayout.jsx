import { Outlet } from 'react-router-dom';
import AppNavbar from './AppNavbar';
import { STUDENT_ACCOUNT_MENU } from './menus';
import SiteFooter from './SiteFooter';

/** Bố cục khu sinh viên: navbar công khai ở trạng thái đã đăng nhập + menu sinh viên + footer. */
export default function StudentLayout() {
  return (
    <>
      <AppNavbar accountMenu={STUDENT_ACCOUNT_MENU} />
      <main id="main" className="flex-grow-1">
        <div className="app-container py-4">
          <Outlet />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
