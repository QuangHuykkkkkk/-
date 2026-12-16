import { useId } from 'react';
import vi from '../../i18n/vi';
import { useCatalog } from './catalogCache';

/**
 * Chọn nhiều loại hình công việc (danh mục job-types) bằng các ô đánh dấu.
 * Loại hình đã chọn nhưng nay đã ngừng dùng vẫn hiện (để bỏ chọn).
 *
 * @param {object} props
 * @param {number[]} props.value                  id đã chọn
 * @param {(ids: number[]) => void} props.onChange
 * @param {string} [props.label]
 * @param {string} [props.error]
 * @param {string} [props.id]
 * @param {boolean} [props.disabled]
 */
export default function JobTypeChecklist({ value = [], onChange, label = vi.pickers.jobType, error, id, disabled }) {
  const autoId = useId();
  const baseId = id ?? autoId;
  const { items, loading, error: loadError, retry } = useCatalog('job-types');
  const selected = new Set((value ?? []).map(Number));
  const known = new Set(items.map((x) => x.id));
  const retired = loading ? [] : [...selected].filter((x) => !known.has(x));

  const toggle = (typeId, checked) => {
    const next = checked ? [...selected, typeId] : [...selected].filter((x) => x !== typeId);
    onChange(next.sort((a, b) => a - b));
  };

  const options = [
    ...items.map((item) => ({ id: item.id, name: item.name })),
    ...retired.map((x) => ({ id: x, name: vi.pickers.jobTypeRetired, retired: true })),
  ];

  return (
    <fieldset id={baseId} aria-invalid={error ? true : undefined} aria-describedby={error ? `${baseId}-error` : `${baseId}-hint`}>
      <legend className="form-label fw-medium fs-6 mb-2">{label}</legend>
      {loading ? (
        <div className="small text-body-secondary">{vi.pickers.loading}</div>
      ) : (
        <div className="d-flex flex-wrap column-gap-3 row-gap-1">
          {options.map((opt) => (
            <div key={opt.id} className="form-check mb-0">
              <input
                id={`${baseId}-${opt.id}`}
                type="checkbox"
                className={`form-check-input ${error ? 'is-invalid' : ''}`}
                checked={selected.has(opt.id)}
                disabled={disabled || (opt.retired && !selected.has(opt.id))}
                onChange={(e) => toggle(opt.id, e.target.checked)}
              />
              <label htmlFor={`${baseId}-${opt.id}`} className={`form-check-label ${opt.retired ? 'text-danger-emphasis' : ''}`}>
                {opt.name}
              </label>
            </div>
          ))}
        </div>
      )}
      <div id={`${baseId}-hint`} className="form-text">
        {vi.pickers.jobTypeHint}
      </div>
      {error && (
        <div id={`${baseId}-error`} className="small text-danger mt-1" role="alert">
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
    </fieldset>
  );
}
