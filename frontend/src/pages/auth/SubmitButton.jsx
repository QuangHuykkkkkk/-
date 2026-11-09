/**
 * Nút gửi form: hiện spinner-border-sm và bị disabled khi đang xử lý (chặn bấm hai lần).
 * @param {object} props
 * @param {boolean} props.loading
 * @param {React.ReactNode} props.children
 * @param {string} [props.className='btn btn-primary w-100']
 */
export default function SubmitButton({ loading, children, className = 'btn btn-primary w-100', ...props }) {
  return (
    <button type="submit" className={className} disabled={loading} aria-busy={loading} {...props}>
      {loading && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
      {children}
    </button>
  );
}
