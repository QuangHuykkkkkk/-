import vi from '../../i18n/vi';

/** Khối báo lỗi tải dữ liệu + nút "Thử lại" */
export default function LoadError({ message, onRetry, className = '' }) {
  return (
    <div className={`alert alert-danger d-flex flex-wrap align-items-center gap-2 ${className}`} role="alert">
      <span className="me-auto">{message}</span>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={onRetry}>
          {vi.common.retry}
        </button>
      )}
    </div>
  );
}
