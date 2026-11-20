import { Link, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import useStudent from '../../hooks/useStudent';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { formatDate } from '../../utils/format';
import StatusBadge from '../common/StatusBadge';

const t = vi.publicJob;
const a = vi.applyButton;

/**
 * Nút ứng tuyển theo GET /jobs/:id/apply-eligibility (chỉ gọi khi là sinh viên):
 *  eligible → "Ứng tuyển ngay" · already_applied → "Bạn đã ứng tuyển · Xem đơn" + trạng thái
 *  can_reapply → "Ứng tuyển lại" + ngày rút · closed/expired/hidden/paused → nút vô hiệu + lý do
 *  Khách → đăng nhập (next). NTD / Admin → ẩn.
 */
function ApplyButton({ job, eligibility, loading, compact = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const applyPath = `/viec-lam/${job.slug}-${job.id}/ung-tuyen`;
  const size = compact ? '' : 'btn-lg';

  if (!user) {
    return (
      <button type="button" className={`btn btn-primary ${size} w-100`} onClick={() => navigate(`/dang-nhap?next=${encodeURIComponent(applyPath)}`)}>
        {!compact && <i className="bi bi-send me-2" aria-hidden="true" />}
        {a.apply}
      </button>
    );
  }
  if (loading || !eligibility) {
    return (
      <button type="button" className={`btn btn-primary ${size} w-100`} disabled>
        <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
        {a.checking}
      </button>
    );
  }

  const { state } = eligibility;
  if (state === 'eligible' || state === 'can_reapply') {
    const date = eligibility.lastWithdrawnAt ?? eligibility.lastClosedAt;
    return (
      <div className="w-100">
        <Link to={applyPath} className={`btn btn-primary ${size} w-100`}>
          {!compact && <i className="bi bi-send me-2" aria-hidden="true" />}
          {state === 'can_reapply' ? a.reapply : a.apply}
        </Link>
        {state === 'can_reapply' && date && !compact && (
          <div className="small text-body-secondary mt-1 text-center">
            {eligibility.lastWithdrawnAt ? a.withdrawnOn(formatDate(date)) : a.closedOn(formatDate(date))}
          </div>
        )}
      </div>
    );
  }
  if (state === 'already_applied') {
    return (
      <div className="w-100 text-center">
        <Link to={`/sinh-vien/don-ung-tuyen/${eligibility.applicationId}`} className={`btn btn-outline-primary ${size} w-100`}>
          <i className="bi bi-check2-circle me-1" aria-hidden="true" />
          {a.alreadyApplied}
        </Link>
        {!compact && eligibility.applicationStatus && (
          <div className="mt-2">
            <StatusBadge domain="application" status={eligibility.applicationStatus} audience="student" />
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="w-100 text-center">
      <button type="button" className={`btn btn-secondary ${size} w-100`} disabled aria-describedby={`apply-reason-${job.id}`}>
        {a.apply}
      </button>
      <div id={`apply-reason-${job.id}`} className="small text-body-secondary mt-1">
        <i className="bi bi-info-circle me-1" aria-hidden="true" />
        {a.reasons[state] ?? eligibility.message}
      </div>
    </div>
  );
}

/**
 * Nút Ứng tuyển / Lưu / Chia sẻ của trang chi tiết việc làm.
 * @param {object} props
 * @param {{ id: number, slug: string, title: string }} props.job
 * @param {'card'|'bar'} [props.variant='card']  bar = thanh dính đáy màn hình điện thoại (không có Chia sẻ)
 * @param {{ data: object|null, loading: boolean }} [props.eligibility]  Kết quả GET /jobs/:id/apply-eligibility (do JobDetailView gọi một lần)
 */
export default function JobActions({ job, variant = 'card', eligibility = { data: null, loading: false } }) {
  const { user } = useAuth();
  const { isStudent, isSaved, toggleSave } = useStudent();
  const navigate = useNavigate();
  const toast = useToast();
  const jobPath = `/viec-lam/${job.slug}-${job.id}`;
  const canApply = !user || isStudent;
  const saved = isStudent && isSaved(job.id);

  const save = () => {
    if (!user) navigate(`/dang-nhap?next=${encodeURIComponent(`${jobPath}?luu=${job.id}`)}`);
    else toggleSave(job.id);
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

  const saveButton = (extra = '') => (
    <button
      type="button"
      className={`btn ${saved ? 'btn-outline-danger' : 'btn-outline-primary'} ${extra}`}
      aria-pressed={saved}
      aria-label={saved ? vi.saveJob.unsave : vi.saveJob.save}
      onClick={save}
    >
      <i className={`bi ${saved ? 'bi-heart-fill' : 'bi-heart'} me-1`} aria-hidden="true" />
      {t.save}
    </button>
  );

  if (variant === 'bar') {
    if (!canApply) return null;
    return (
      <div className="job-actions-bar d-lg-none" role="group" aria-label={t.actionsLabel}>
        <div className="flex-grow-1">
          <ApplyButton job={job} eligibility={eligibility.data} loading={eligibility.loading} compact />
        </div>
        {saveButton()}
      </div>
    );
  }

  return (
    <div className="d-grid gap-2" role="group" aria-label={t.actionsLabel}>
      {canApply && <ApplyButton job={job} eligibility={eligibility.data} loading={eligibility.loading} />}
      <div className="d-flex gap-2">
        {canApply && saveButton('flex-fill')}
        <button type="button" className="btn btn-outline-secondary flex-fill" onClick={share}>
          <i className="bi bi-share me-1" aria-hidden="true" />
          {t.share}
        </button>
      </div>
    </div>
  );
}
