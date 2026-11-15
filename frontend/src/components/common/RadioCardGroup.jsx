import { useId } from 'react';
import '../../pages/auth/auth.css';

/**
 * Nhóm radio dạng thẻ (card) — dùng radio thật ẩn bằng .btn-check nên điều hướng bằng phím mũi tên vẫn chạy.
 * Dùng chung lớp .role-card với thẻ chọn vai trò ở trang Đăng ký.
 *
 * @param {object} props
 * @param {string} props.legend
 * @param {{ value: string, label: string, description?: string, icon?: string }[]} props.options
 * @param {string} props.value
 * @param {(value: string) => void} props.onChange
 * @param {string} [props.error]
 * @param {boolean} [props.disabled]
 * @param {'row'|'column'} [props.layout='row']
 * @param {React.ReactNode} [props.badge]
 */
export default function RadioCardGroup({ legend, options, value, onChange, error, disabled, layout = 'row', badge }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="form-label fw-medium fs-6 d-flex align-items-center gap-2">
        {legend}
        {badge}
      </legend>
      <div className={layout === 'row' ? 'row row-cols-1 row-cols-sm-3 g-2' : 'd-grid gap-2'}>
        {options.map((option) => (
          <div className={layout === 'row' ? 'col' : ''} key={option.value}>
            <input
              type="radio"
              className="btn-check"
              name={name}
              id={`${name}-${option.value}`}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              disabled={disabled}
            />
            <label className="card role-card h-100 p-3" htmlFor={`${name}-${option.value}`}>
              <span className="d-flex align-items-start gap-2">
                {option.icon && <i className={`bi ${option.icon} fs-4 text-primary-emphasis`} aria-hidden="true" />}
                <span className="flex-grow-1">
                  <span className="d-block fw-semibold">{option.label}</span>
                  {option.description && <span className="d-block small text-body-secondary">{option.description}</span>}
                </span>
                <i className="bi bi-check-circle-fill role-card-check" aria-hidden="true" />
              </span>
            </label>
          </div>
        ))}
      </div>
      {error && (
        <div className="invalid-feedback d-block" role="alert">
          {error}
        </div>
      )}
    </fieldset>
  );
}
