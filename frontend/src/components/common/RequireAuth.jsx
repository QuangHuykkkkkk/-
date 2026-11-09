import { Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';

/**
 * Bảo vệ route theo đăng nhập + vai trò + trạng thái tài khoản.
 *
 * - Chưa đăng nhập        → /dang-nhap?next=<url hiện tại>
 * - status 'unverified'   → /xac-thuc-email
 * - status 'locked'       → /tai-khoan-bi-khoa
 * - Sai vai trò           → /403
 *
 * @example <Route element={<RequireAuth roles={['student']} />}> ... </Route>
 * @param {object} props
 * @param {('student'|'employer'|'admin')[]} [props.roles]  Bỏ trống = mọi vai trò đã đăng nhập
 * @param {React.ReactNode} [props.children]  Bỏ trống = render <Outlet />
 */
export default function RequireAuth({ roles, children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate replace to={`/dang-nhap?next=${encodeURIComponent(next)}`} />;
  }

  if (user.status === 'unverified') {
    return <Navigate replace to="/xac-thuc-email" state={{ email: user.email }} />;
  }

  if (user.status === 'locked') {
    return <Navigate replace to="/tai-khoan-bi-khoa" state={{ lockReason: user.lockReason }} />;
  }

  if (roles?.length && !roles.includes(user.role)) {
    return <Navigate replace to="/403" state={{ from: location.pathname }} />;
  }

  return children ?? <Outlet />;
}
