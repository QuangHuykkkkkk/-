import { Navigate } from 'react-router-dom';
import useMediaQuery from '../../hooks/useMediaQuery';

/** Trang gốc của khu tài khoản: màn hình rộng mở sẵn mục đầu, điện thoại chỉ hiện danh sách */
export default function AccountIndex() {
  const isDesktop = useMediaQuery('(min-width: 992px)');
  return isDesktop ? <Navigate to="bao-mat" replace /> : null;
}
