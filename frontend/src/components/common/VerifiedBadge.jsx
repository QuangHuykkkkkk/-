import useTooltip from '../../hooks/useTooltip';
import vi from '../../i18n/vi';
import { formatDate } from '../../utils/format';

/**
 * Nhãn xác minh nhà tuyển dụng.
 * - Có verifiedAt: icon khiên + "Đã xác minh", tooltip "Đã xác minh bởi nền tảng ngày dd/MM/yyyy".
 * - Không có: "Chưa xác minh" màu trung tính (không dùng đỏ).
 *
 * @param {object} props
 * @param {string|null} [props.verifiedAt=null] Chuỗi ISO thời điểm xác minh
 * @param {string} [props.className]
 */
export default function VerifiedBadge({ verifiedAt = null, className = '' }) {
  const tooltipText = verifiedAt ? vi.verified.tooltip(formatDate(verifiedAt)) : '';
  const ref = useTooltip(tooltipText, { enabled: Boolean(verifiedAt) });

  if (!verifiedAt) {
    return (
      <span className={`badge rounded-pill badge-soft badge-soft-neutral ${className}`}>
        <i className="bi bi-shield" aria-hidden="true" />
        {vi.verified.notVerified}
      </span>
    );
  }

  return (
    <span
      ref={ref}
      tabIndex={0}
      className={`badge rounded-pill badge-soft badge-soft-success ${className}`}
      aria-label={`${vi.verified.verified}. ${tooltipText}`}
    >
      <i className="bi bi-patch-check-fill" aria-hidden="true" />
      {vi.verified.verified}
    </span>
  );
}
