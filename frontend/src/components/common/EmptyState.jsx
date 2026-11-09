/**
 * Trạng thái rỗng (chưa có dữ liệu / không có kết quả).
 *
 * @param {object} props
 * @param {string} [props.icon='bi-inbox']   Lớp Bootstrap Icons
 * @param {string} props.title
 * @param {React.ReactNode} [props.description]
 * @param {React.ReactNode} [props.action]   Nút hành động (ví dụ "Xoá bộ lọc")
 * @param {string} [props.className]
 */
export default function EmptyState({ icon = 'bi-inbox', title, description, action, className = '' }) {
  return (
    <div className={`text-center py-5 px-3 ${className}`}>
      <i className={`bi ${icon} display-5 text-body-tertiary d-block mb-3`} aria-hidden="true" />
      <h2 className="h5 fw-semibold">{title}</h2>
      {description && <p className="text-body-secondary mx-auto mb-3" style={{ maxWidth: 420 }}>{description}</p>}
      {action}
    </div>
  );
}
