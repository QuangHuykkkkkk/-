import vi from '../../i18n/vi';

/**
 * Thông báo lỗi API chung (lỗi mạng / lỗi hệ thống) kèm nút "Thử lại".
 * Dữ liệu đã nhập trong form được giữ nguyên.
 *
 * @param {object} props
 * @param {{ message: string }|null} props.error
 * @param {() => void} [props.onRetry]
 * @param {boolean} [props.retrying=false]
 */
export default function ApiErrorAlert({ error, onRetry, retrying = false }) {
  if (!error) return null;
  return (
    <div className="alert alert-danger d-flex align-items-start gap-2" role="alert">
      <i className="bi bi-wifi-off fs-5" aria-hidden="true" />
      <div className="flex-grow-1">
        <div>{error.message}</div>
        {onRetry && (
          <button type="button" className="btn btn-sm btn-outline-danger mt-2" onClick={onRetry} disabled={retrying}>
            {retrying && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {vi.common.retry}
          </button>
        )}
      </div>
    </div>
  );
}
