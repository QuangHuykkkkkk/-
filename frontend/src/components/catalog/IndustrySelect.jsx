import { useId, useMemo } from 'react';
import vi from '../../i18n/vi';
import { useCatalog } from './catalogCache';

/**
 * Chọn ngành nghề: form-select có optgroup theo ngành cha.
 * Ngành cha có ngành con → nhãn nhóm (không chọn được); ngành cấp 1 không có con → chọn trực tiếp.
 *
 * @param {object} props
 * @param {number|null} props.value
 * @param {(id: number|null, item?: object) => void} props.onChange
 * @param {string} [props.label='Ngành nghề']
 * @param {boolean} [props.disabled]
 * @param {boolean} [props.required]
 * @param {string} [props.error]
 * @param {string} [props.id]
 */
export default function IndustrySelect({ value, onChange, label = vi.pickers.industry, disabled, required, error, id }) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const { items, loading, error: loadError, retry } = useCatalog('industries');

  const groups = useMemo(() => {
    const roots = items.filter((x) => !x.parentId);
    return roots.map((root) => ({ root, children: items.filter((x) => x.parentId === root.id) }));
  }, [items]);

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
        {groups.map(({ root, children }) =>
          children.length ? (
            <optgroup key={root.id} label={root.name}>
              {children.map((child) => (
                <option key={child.id} value={child.id}>
                  {child.name}
                </option>
              ))}
            </optgroup>
          ) : (
            <option key={root.id} value={root.id}>
              {root.name}
            </option>
          ),
        )}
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
