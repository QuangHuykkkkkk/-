import { Navigate, Outlet, useSearchParams } from 'react-router-dom';
import { ROLE_HOME } from '../../config';
import useAuth from '../../hooks/useAuth';
import { isSafeNext } from '../../utils/validators';

/**
 * Chỉ dành cho khách (đăng nhập, đăng ký, quên mật khẩu…).
 * Đã đăng nhập → chuyển tới ?next= (nếu là đường dẫn nội bộ hợp lệ) hoặc trang chủ của vai trò.
 *
 * @param {object} props
 * @param {React.ReactNode} [props.children]  Bỏ trống = render <Outlet />
 */
export default function GuestOnly({ children }) {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  if (user) {
    const next = searchParams.get('next');
    return <Navigate replace to={isSafeNext(next) ? next : (ROLE_HOME[user.role] ?? '/')} />;
  }

  return children ?? <Outlet />;
}
