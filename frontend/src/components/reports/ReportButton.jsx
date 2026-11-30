import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import useReport from '../../hooks/useReport';
import vi from '../../i18n/vi';

/** Tham số URL giữ đối tượng cần báo cáo khi khách phải đăng nhập trước */
const PARAM = 'bao-cao';
const keyOf = (target) => `${target.type === 'job_post' ? 'tin' : 'ntd'}-${target.id}`;

/**
 * Nút mở form báo cáo.
 * - Khách: chuyển tới đăng nhập, đăng nhập xong tự mở lại form đúng đối tượng.
 * - Admin: không hiện. NTD: không hiện với tin / trang của chính mình.
 *
 * @param {object} props
 * @param {{ type: 'job_post'|'employer', id: number, title: string, employerName?: string }} props.target
 * @param {number} [props.employerId]  NTD sở hữu đối tượng
 * @param {string} props.label
 * @param {string} [props.className]
 */
export default function ReportButton({ target, employerId, label, className = 'btn btn-link btn-sm text-danger-emphasis px-0' }) {
  const { user } = useAuth();
  const { openReport } = useReport();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const pending = searchParams.get(PARAM);
  const key = keyOf(target);
  const handled = useRef(false);

  const isOwner = user?.role === 'employer' && Boolean(employerId) && user.employerProfileId === employerId;
  const allowed = !user || (['student', 'employer'].includes(user.role) && !isOwner);

  useEffect(() => {
    if (pending !== key || !user || handled.current) return;
    handled.current = true;
    if (allowed) openReport(target);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(PARAM);
        return next;
      },
      { replace: true },
    );
    // target là đối tượng tạo mới mỗi lần render: chỉ xét theo key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, key, user, allowed]);

  if (!allowed) return null;

  const open = () => {
    if (user) {
      openReport(target);
      return;
    }
    const params = new URLSearchParams(location.search);
    params.set(PARAM, key);
    navigate(`/dang-nhap?next=${encodeURIComponent(`${location.pathname}?${params}`)}`);
  };

  return (
    <button type="button" className={className} onClick={open} title={user ? undefined : vi.reports.loginHint}>
      <i className="bi bi-flag me-1" aria-hidden="true" />
      {label}
    </button>
  );
}
