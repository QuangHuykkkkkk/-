import { Outlet } from 'react-router-dom';
import Brand from './Brand';

/**
 * Bố cục trang lỗi (403, 404, 500, tài khoản bị khoá, tin không còn tồn tại).
 * @param {{ children?: React.ReactNode }} props  Bỏ trống = render <Outlet />
 */
export default function ErrorLayout({ children }) {
  return (
    <div className="min-vh-100 d-flex flex-column bg-body-tertiary">
      <header className="border-bottom bg-body">
        <div className="app-container py-3">
          <Brand />
        </div>
      </header>
      <main id="main" className="flex-grow-1 d-flex align-items-center justify-content-center px-3 py-5">
        {children ?? <Outlet />}
      </main>
    </div>
  );
}
