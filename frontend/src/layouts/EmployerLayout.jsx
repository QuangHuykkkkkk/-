import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import * as recruitmentApi from '../api/recruitmentApi';
import vi from '../i18n/vi';
import DashboardLayout from './DashboardLayout';
import { EMPLOYER_MENU } from './menus';

/** Mục menu ↔ số việc cần xử lý */
const BADGE_OF = {
  '/ntd/ung-vien': 'newApplications',
  '/ntd/lich-phong-van': 'rescheduleRequests',
  '/ntd/de-nghi': 'pendingOffers',
};
const REFRESH_MS = 60 * 1000;

/**
 * Bố cục khu vực nhà tuyển dụng: DashboardLayout + số hồ sơ mới / yêu cầu đổi lịch / đề nghị chờ trả lời
 * (cập nhật khi chuyển trang và mỗi phút).
 */
export default function EmployerLayout() {
  const location = useLocation();
  const [counts, setCounts] = useState(null);

  useEffect(() => {
    let active = true;
    const load = () =>
      recruitmentApi
        .employerPending()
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
    () => EMPLOYER_MENU.map((item) => ({ ...item, badge: counts && BADGE_OF[item.to] ? counts[BADGE_OF[item.to]] : 0 })),
    [counts],
  );

  return <DashboardLayout menu={menu} areaTitle={vi.dashboard.employerArea} homePath="/ntd" />;
}
