import { useNavigate } from 'react-router-dom';
import useAuth from './useAuth';

/**
 * Đăng xuất: chuyển về trang chủ công khai rồi gọi /auth/logout và xoá phiên.
 * Không cần hộp xác nhận.
 * @returns {() => Promise<void>}
 */
export default function useLogout() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  return async () => {
    navigate('/', { replace: true });
    await logout();
  };
}
