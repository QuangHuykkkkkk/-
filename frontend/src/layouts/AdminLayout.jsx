import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import * as adminApi from '../api/adminApi';
import vi from '../i18n/vi';
import DashboardLayout from './DashboardLayout';
import { ADMIN_MENU } from './menus';

/** Mục menu ↔ số việc cần xử lý */
const BADGE_OF = {
  // Duyệt xác minh và Kiểm duyệt tin đang dùng trang của nhóm chạy dữ liệu giả lập (VITE_MOCK_PATHS)
  // → chưa hiện số thật từ backend để không lệch với danh sách trên trang; nối backend xong thì thêm lại:
  // '/admin/xac-minh': 'verifications', '/admin/kiem-duyet-tin': 'jobs',
  '/admin/bao-cao-vi-pham': 'reports',
};
const REFRESH_MS = 60 * 1000;

/**
 * Bố cục khu vực quản trị: DashboardLayout + số việc cần xử lý thật trên menu
 * (cập nhật khi chuyển trang và mỗi phút).
 */
export default function AdminLayout() {
  const location = useLocation();
  const [counts, setCounts] = useState(null);

  useEffect(() => {
    let active = true;
    const load = () =>
      adminApi
        .getPendingCounts()
        .then((data) => active && setCounts(data))
        .catch(() => {});
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [location.pathname]);

  const menu = useMemo(
    () => ADMIN_MENU.map((item) => ({ ...item, badge: counts && BADGE_OF[item.to] ? counts[BADGE_OF[item.to]] : 0 })),
    [counts],
  );

  return <DashboardLayout menu={menu} areaTitle={vi.dashboard.adminArea} homePath="/admin" />;
}
