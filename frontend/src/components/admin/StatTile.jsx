import { Link } from 'react-router-dom';

/**
 * Ô số liệu: một con số lớn + nhãn + dòng phụ.
 * @param {object} props
 * @param {string} props.label
 * @param {number|string} props.value
 * @param {string} [props.icon]   Lớp Bootstrap Icons
 * @param {React.ReactNode} [props.hint]
 * @param {string} [props.to]     Bấm vào để mở trang chi tiết
 */
export default function StatTile({ label, value, icon, hint, to }) {
  const body = (
    <div className="card-body d-flex align-items-start gap-3">
      {icon && (
        <span className="role-shortcut-icon text-primary-emphasis fs-4 flex-shrink-0" aria-hidden="true">
          <i className={`bi ${icon}`} />
        </span>
      )}
      <div className="min-w-0">
        <div className="small text-body-secondary">{label}</div>
        <div className="fs-3 fw-bold lh-sm">{typeof value === 'number' ? value.toLocaleString('vi-VN') : value}</div>
        {hint && <div className="small text-body-secondary mt-1">{hint}</div>}
      </div>
    </div>
  );
  return (
    <div className="card h-100 position-relative">
      {body}
      {to && <Link to={to} className="stretched-link" aria-label={label} />}
    </div>
  );
}
