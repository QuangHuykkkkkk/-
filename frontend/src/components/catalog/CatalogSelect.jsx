import { useId } from 'react';
import vi from '../../i18n/vi';
import { useCatalog } from './catalogCache';

/**
 * form-select đơn giản cho một loại danh mục (dùng bởi JobTypeSelect, DocumentTypeSelect).
 *
 * @param {object} props
 * @param {string} props.type          Loại danh mục, ví dụ 'job-types'
 * @param {string} props.label
 * @param {number|null} props.value    id đang chọn
 * @param {(id: number|null, item?: object) => void} props.onChange
 * @param {boolean} [props.disabled]
 * @param {boolean} [props.required]
 * @param {string} [props.error]       Thông báo lỗi hiển thị dưới ô
 * @param {string} [props.id]
 */
export default function CatalogSelect({ type, label, value, onChange, disabled, required, error, id }) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const { items, loading, error: loadError, retry } = useCatalog(type);

  return (
    <div>
      <label htmlFor={selectId} className="form-label fw-medium">
        {label}
        {required && <span className="text-danger" aria-hidden="true"> *</span>}
      </label>
      <select
        id={selectId}
        className={`form-select ${error ? 'is-invalid' : ''}`}
        value={value ?? ''}
        disabled={disabled || loading}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${selectId}-error` : undefined}
        onChange={(e) => {
          const nextId = e.target.value ? Number(e.target.value) : null;
          onChange(nextId, items.find((x) => x.id === nextId));
        }}
      >
        <option value="">{loading ? vi.pickers.loading : vi.pickers.choose(label)}</option>
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
      {error && (
        <div id={`${selectId}-error`} className="invalid-feedback" role="alert">
          {error}
        </div>
      )}
      {loadError && (
        <div className="small text-danger-emphasis mt-1" role="alert">
          {vi.pickers.loadError}{' '}
          <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={retry}>
            {vi.pickers.retry}
          </button>
        </div>
      )}
    </div>
  );
}
