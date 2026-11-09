import { Link, Outlet } from 'react-router-dom';
import vi from '../i18n/vi';
import Brand from './Brand';

/** Bố cục trang xác thực: nền nhạt, logo, thẻ rộng tối đa 420px ở giữa, không có menu. */
export default function AuthLayout() {
  return (
    <div className="bg-body-tertiary min-vh-100 d-flex flex-column align-items-center justify-content-center px-3 py-5">
      <Brand className="fs-4 mb-4" />
      <main id="main" className="card shadow-sm border-0 w-100" style={{ maxWidth: 420 }}>
        <div className="card-body p-4 p-sm-5">
          <Outlet />
        </div>
      </main>
      <Link to="/" className="mt-4 small d-inline-flex align-items-center gap-1">
        <i className="bi bi-arrow-left" aria-hidden="true" />
        {vi.common.backHome}
      </Link>
    </div>
  );
}
