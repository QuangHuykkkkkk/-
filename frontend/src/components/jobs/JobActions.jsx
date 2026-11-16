import { useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';

const t = vi.publicJob;

/**
 * Nút Ứng tuyển ngay / Lưu / Chia sẻ của trang chi tiết việc làm.
 * - Khách: Ứng tuyển / Lưu → /dang-nhap?next=… (trang đăng nhập hiện câu ngữ cảnh tương ứng).
 * - Sinh viên: Đợt 1 chuyển tới trang "Sắp có".
 * - NTD / Admin: ẩn Ứng tuyển và Lưu.
 *
 * @param {object} props
 * @param {{ id: number, slug: string, title: string }} props.job
 * @param {'card'|'bar'} [props.variant='card']  bar = thanh dính đáy màn hình điện thoại (không có Chia sẻ)
 */
export default function JobActions({ job, variant = 'card' }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const jobPath = `/viec-lam/${job.slug}-${job.id}`;
  const canApply = !user || user.role === 'student';

  const go = (suffix) => {
    const target = `${jobPath}/${suffix}`;
    navigate(user ? target : `/dang-nhap?next=${encodeURIComponent(target)}`);
  };

  const share = async () => {
    const url = `${window.location.origin}${jobPath}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: job.title, url });
      } catch {
        /* người dùng huỷ chia sẻ */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t.linkCopied);
    } catch {
      toast.error(t.copyFailed);
    }
  };

  if (variant === 'bar') {
    if (!canApply) return null;
    return (
      <div className="job-actions-bar d-lg-none" role="group" aria-label={t.actionsLabel}>
        <button type="button" className="btn btn-primary flex-grow-1" onClick={() => go('ung-tuyen')}>
          {t.apply}
        </button>
        <button type="button" className="btn btn-outline-primary" onClick={() => go('luu')}>
          <i className="bi bi-heart me-1" aria-hidden="true" />
          {t.save}
        </button>
      </div>
    );
  }

  return (
    <div className="d-grid gap-2" role="group" aria-label={t.actionsLabel}>
      {canApply && (
        <button type="button" className="btn btn-primary btn-lg w-100" onClick={() => go('ung-tuyen')}>
          <i className="bi bi-send me-2" aria-hidden="true" />
          {t.apply}
        </button>
      )}
      <div className="d-flex gap-2">
        {canApply && (
          <button type="button" className="btn btn-outline-primary flex-fill" onClick={() => go('luu')}>
            <i className="bi bi-heart me-1" aria-hidden="true" />
            {t.save}
          </button>
        )}
        <button type="button" className="btn btn-outline-secondary flex-fill" onClick={share}>
          <i className="bi bi-share me-1" aria-hidden="true" />
          {t.share}
        </button>
      </div>
    </div>
  );
}
