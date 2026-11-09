import { Outlet } from 'react-router-dom';
import AppNavbar from './AppNavbar';
import SiteFooter from './SiteFooter';

/** Bố cục trang công khai (khách và người đã đăng nhập xem trang công khai). */
export default function PublicLayout() {
  return (
    <>
      <AppNavbar />
      <main id="main" className="flex-grow-1">
        <Outlet />
      </main>
      <SiteFooter />
    </>
  );
}
