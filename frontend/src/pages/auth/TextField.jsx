import { forwardRef, useId } from 'react';

/**
 * Ô nhập có nhãn hiển thị, lỗi dưới ô (is-invalid + invalid-feedback) và aria-describedby.
 *
 * @param {object} props
 * @param {string} props.label
 * @param {React.ReactNode} [props.error]  Thông báo lỗi; rỗng = hợp lệ
 * @param {string} [props.hint]           Gợi ý dưới ô
 * @param {string} [props.className]      Lớp cho thẻ bọc (mặc định mb-3)
 * Các props còn lại truyền thẳng vào <input>.
 */
const TextField = forwardRef(function TextField({ label, error, hint, className = 'mb-3', id, ...inputProps }, ref) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={className}>
      <label htmlFor={inputId} className="form-label fw-medium">
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        className={`form-control ${error ? 'is-invalid' : ''}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...inputProps}
      />
      {error && (
        <div id={errorId} className="invalid-feedback" role="alert">
          {error}
        </div>
      )}
      {hint && (
        <div id={hintId} className="form-text">
          {hint}
        </div>
      )}
    </div>
  );
});

export default TextField;
