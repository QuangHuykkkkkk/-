import { useId, useMemo } from 'react';
import vi from '../../i18n/vi';
import { useCatalog } from './catalogCache';
import './IndustryMultiSelect.css';

const t = vi.pickers;

/**
 * Chọn nhiều ngành dạng cây: chọn được cả ngành cha lẫn ngành con.
 * Chọn ngành cha = gồm mọi ngành con, nên danh sách chỉ giữ ngành cha (không lặp lại ngành con).
 *
 * @param {object} props
 * @param {{ id: number, name: string }[]} props.value
 * @param {(value: { id: number, name: string }[]) => void} props.onChange
 * @param {string} [props.label='Ngành nghề']
 * @param {string} [props.error]
 */
export default function IndustryMultiSelect({ value, onChange, label = t.industry, error }) {
  const baseId = useId();
  const { items, loading, error: loadError, retry } = useCatalog('industries');
  const groups = useMemo(
    () => items.filter((x) => !x.parentId).map((root) => ({ root, children: items.filter((x) => x.parentId === root.id) })),
    [items],
  );

  const selected = new Set(value.map((x) => x.id));
  const pick = ({ id, name }) => ({ id, name });
  const without = (ids) => value.filter((x) => !ids.includes(x.id));

  const toggleRoot = ({ root, children }) =>
    onChange(selected.has(root.id) ? without([root.id]) : [...without(children.map((c) => c.id)), pick(root)]);

  const toggleChild = ({ root, children }, child) => {
    // Bỏ một ngành con khi đang chọn ngành cha → chuyển thành các ngành con còn lại
    if (selected.has(root.id)) onChange([...without([root.id]), ...children.filter((c) => c.id !== child.id).map(pick)]);
    else if (selected.has(child.id)) onChange(without([child.id]));
    else onChange([...value, pick(child)]);
  };

  const checkbox = (item, { checked, indeterminate = false, onToggle, className = '' }) => (
    <div className={`form-check mb-0 py-1 ${className}`}>
      <input
        id={`${baseId}-${item.id}`}
        type="checkbox"
        className="form-check-input"
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = indeterminate;
        }}
        onChange={onToggle}
      />
      <label htmlFor={`${baseId}-${item.id}`} className="form-check-label d-block">
        {item.name}
      </label>
    </div>
  );

  return (
    <div>
      <div id={`${baseId}-label`} className="form-label fw-medium">
        {label}
      </div>
      <div className="dropdown">
        <button
          id={`${baseId}-button`}
          type="button"
          className={`form-select text-start ${error ? 'is-invalid' : ''}`}
          data-bs-toggle="dropdown"
          data-bs-auto-close="outside"
          aria-expanded="false"
          aria-labelledby={`${baseId}-label ${baseId}-button`}
          aria-describedby={error ? `${baseId}-error` : undefined}
          disabled={loading}
        >
          {loading ? t.loading : value.length ? t.industryCount(value.length) : t.choose(label)}
        </button>
        <div className="dropdown-menu w-100 p-3 industry-menu" role="group" aria-labelledby={`${baseId}-label`}>
          <p className="small text-body-secondary mb-2">{t.industryHint}</p>
          <ul className="list-unstyled mb-0 industry-tree">
            {groups.map((group) => {
              const { root, children } = group;
              const all = selected.has(root.id);
              return (
                <li key={root.id}>
                  {checkbox(root, {
                    checked: all,
                    indeterminate: !all && children.some((c) => selected.has(c.id)),
                    onToggle: () => toggleRoot(group),
                    className: 'fw-semibold',
                  })}
                  {children.length > 0 && (
                    <ul className="list-unstyled ps-4" aria-label={root.name}>
                      {children.map((child) => (
                        <li key={child.id}>{checkbox(child, { checked: all || selected.has(child.id), onToggle: () => toggleChild(group, child) })}</li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      {value.length > 0 && (
        <ul className="list-unstyled d-flex flex-wrap gap-2 mt-2 mb-0" aria-label={t.industriesSelected}>
          {value.map((x) => (
            <li key={x.id} className="badge rounded-pill badge-soft badge-soft-info badge-md">
              {x.name}
              <button type="button" className="btn btn-sm btn-link p-0 ms-1 text-reset" onClick={() => onChange(without([x.id]))} aria-label={t.industryRemove(x.name)}>
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <div id={`${baseId}-error`} className="text-danger small mt-1" role="alert">
          {error}
        </div>
      )}
      {loadError && (
        <div className="small text-danger-emphasis mt-1" role="alert">
          {t.loadError}{' '}
          <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={retry}>
            {t.retry}
          </button>
        </div>
      )}
    </div>
  );
}
