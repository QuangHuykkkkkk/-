import { forwardRef, useId, useState } from 'react';
import vi from '../../i18n/vi';

/**
 * Ô mật khẩu có nút hiện/ẩn trong input-group.
 *
 * @param {object} props
 * @param {string} props.label
 * @param {React.ReactNode} [props.error]
 * @param {string} [props.describedBy]   id phần tử mô tả thêm (ví dụ danh sách điều kiện)
 * @param {React.ReactNode} [props.children]  Nội dung dưới ô (ví dụ PasswordChecklist)
 * @param {string} [props.labelAction]   Phần tử bên phải nhãn (ví dụ link "Quên mật khẩu?")
 * Các props còn lại truyền thẳng vào <input>.
 */
const PasswordField = forwardRef(function PasswordField(
  { label, error, describedBy, children, labelAction, id, ...inputProps },
  ref,
) {
  const [visible, setVisible] = useState(false);
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;
  const ariaDescribedBy = [error ? errorId : null, describedBy].filter(Boolean).join(' ') || undefined;

  return (
    <div className="mb-3">
      <div className="d-flex justify-content-between align-items-baseline">
        <label htmlFor={inputId} className="form-label fw-medium">
          {label}
        </label>
        {labelAction}
      </div>
      <div className={`input-group has-validation ${error ? 'is-invalid' : ''}`}>
        <input
          ref={ref}
          id={inputId}
          type={visible ? 'text' : 'password'}
          className={`form-control ${error ? 'is-invalid' : ''}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={ariaDescribedBy}
          {...inputProps}
        />
        <button
          type="button"
          className="btn btn-outline-secondary"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-label={visible ? vi.password.hide : vi.password.show}
          aria-controls={inputId}
        >
          <i className={`bi ${visible ? 'bi-eye-slash' : 'bi-eye'}`} aria-hidden="true" />
        </button>
        {error && (
          <div id={errorId} className="invalid-feedback" role="alert">
            {error}
          </div>
        )}
      </div>
      {children}
    </div>
  );
});

export default PasswordField;
