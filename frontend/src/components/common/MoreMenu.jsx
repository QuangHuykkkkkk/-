/**
 * Nút ⋯ mở danh sách thao tác phụ (Bootstrap Dropdown).
 * @param {{ label: string, className?: string, children: React.ReactNode }} props  children: một nút .dropdown-item
 */
export default function MoreMenu({ label, className = '', children }) {
  return (
    <div className={`dropdown align-self-start position-relative ${className}`}>
      <button type="button" className="btn btn-sm btn-link text-body icon-btn" data-bs-toggle="dropdown" aria-expanded="false" aria-label={label}>
        <i className="bi bi-three-dots" aria-hidden="true" />
      </button>
      <ul className="dropdown-menu dropdown-menu-end">
        <li>{children}</li>
      </ul>
    </div>
  );
}
