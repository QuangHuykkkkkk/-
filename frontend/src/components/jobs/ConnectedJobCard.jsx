import { useLocation, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { withPendingSave } from '../../hooks/usePendingSave';
import useStudent from '../../hooks/useStudent';
import JobCard from '../common/JobCard';

/**
 * JobCard nối với dữ liệu sinh viên:
 *  - tim: trạng thái lấy từ savedIds (StudentContext), bấm là đổi ngay (lạc quan)
 *  - khách bấm tim → /dang-nhap?next=<trang hiện tại>?luu=<jobId> (đăng nhập xong tự lưu)
 *  - NTD / Admin: không có tim
 *  - nhãn "Đã ứng tuyển" lấy từ job.applied (API gửi kèm khi có token sinh viên)
 * @param {object} props
 * @param {object} props.job   thẻ tin từ API
 * @param {React.ReactNode} [props.footer]
 */
export default function ConnectedJobCard({ job, footer }) {
  const { user } = useAuth();
  const { isStudent, isSaved, toggleSave } = useStudent();
  const navigate = useNavigate();
  const location = useLocation();
  const canSave = !user || isStudent;

  const onToggleSave = () => {
    if (!user) {
      navigate(`/dang-nhap?next=${encodeURIComponent(withPendingSave(location, job.id))}`);
      return;
    }
    toggleSave(job.id);
  };

  return (
    <JobCard
      job={job}
      saved={isStudent && isSaved(job.id)}
      applied={isStudent && Boolean(job.applied)}
      onToggleSave={canSave ? onToggleSave : undefined}
      footer={footer}
    />
  );
}
