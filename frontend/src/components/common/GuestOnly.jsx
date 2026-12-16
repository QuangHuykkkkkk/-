import { Navigate, Outlet, useSearchParams } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { pathAfterLogin } from '../../utils/validators';

/**
 * Chỉ dành cho khách (đăng nhập, đăng ký, quên mật khẩu…).
 * Đã đăng nhập → chuyển như sau khi đăng nhập (xem pathAfterLogin).
 *
 * @param {object} props
 * @param {React.ReactNode} [props.children]  Bỏ trống = render <Outlet />
 */
export default function GuestOnly({ children }) {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  if (user) {
    const next = searchParams.get('next');
    return <Navigate replace to={pathAfterLogin(user.role, next)} />;
  }

  return children ?? <Outlet />;
}
