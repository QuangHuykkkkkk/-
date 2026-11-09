import { getStatusMeta } from '../../utils/status';

/**
 * Nhãn trạng thái thống nhất toàn hệ thống — luôn hiện chữ + icon (không chỉ dùng màu).
 *
 * @param {object} props
 * @param {'application'|'job'|'verification'|'interview'|'offer'|'report'|'account'} props.domain
 * @param {string} props.status   Giá trị trạng thái, ví dụ 'applied', 'open'
 * @param {'student'|'employer'|'admin'} [props.audience='student'] Góc nhìn để chọn nhãn
 * @param {'sm'|'md'} [props.size='sm']
 * @param {string} [props.className]
 */
export default function StatusBadge({ domain, status, audience = 'student', size = 'sm', className = '' }) {
  const { tone, icon, label } = getStatusMeta(domain, status, audience);
  return (
    <span className={`badge rounded-pill badge-soft badge-soft-${tone} ${size === 'md' ? 'badge-md' : ''} ${className}`}>
      <i className={`bi ${icon}`} aria-hidden="true" />
      {label}
    </span>
  );
}
