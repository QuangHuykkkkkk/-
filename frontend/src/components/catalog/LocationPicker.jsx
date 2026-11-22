import { useId } from 'react';
import vi from '../../i18n/vi';
import { useCatalog } from './catalogCache';

/** Một ô chọn cấp hành chính */
function LevelSelect({ id, level, parentId, enabled, value, onSelect, required, disabled, error }) {
  const label = vi.catalog.locations.levels[level];
  const params = level === 'province' ? {} : { parentId };
  const { items, loading, error: loadError, retry } = useCatalog('locations', params, enabled);
  const placeholder = !enabled
    ? vi.pickers.chooseParentFirst(vi.catalog.locations.levels.province)
    : loading
      ? vi.pickers.loading
      : vi.pickers.choose(label);

  return (
    <div className="col-12 col-md-6">
      <label htmlFor={id} className="form-label fw-medium">
        {label}
        {required && <span className="text-danger" aria-hidden="true"> *</span>}
      </label>
      <select
        id={id}
        className={`form-select ${error ? 'is-invalid' : ''}`}
        value={value ?? ''}
        disabled={disabled || !enabled || loading}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => onSelect(e.target.value ? Number(e.target.value) : null)}
      >
        <option value="">{placeholder}</option>
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
      {error && (
        <div id={`${id}-error`} className="invalid-feedback" role="alert">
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

/**
 * Chọn khu vực 2 cấp (đơn vị hành chính từ 01/07/2025): Tỉnh/Thành phố → Phường/Xã/Đặc khu.
 * Đổi tỉnh thì xoá phường/xã đã chọn.
 *
 * @param {object} props
 * @param {{ provinceId: number|null, wardId: number|null }} props.value
 * @param {(value: { provinceId, wardId }) => void} props.onChange
 * @param {'province'|'ward'} [props.requiredLevel='province']  Bắt buộc chọn tới cấp này
 * @param {boolean} [props.disabled]
 * @param {{ provinceId?: string, wardId?: string }} [props.errors]  Lỗi từng ô
 */
export default function LocationPicker({ value, onChange, requiredLevel = 'province', disabled, errors = {} }) {
  const baseId = useId();
  const current = { provinceId: null, wardId: null, ...value };

  return (
    <fieldset className="row g-3">
      <legend className="visually-hidden">{vi.catalog.types.locations.tab}</legend>
      <LevelSelect
        id={`${baseId}-province`}
        level="province"
        enabled
        value={current.provinceId}
        onSelect={(id) => onChange({ provinceId: id, wardId: null })}
        required
        disabled={disabled}
        error={errors.provinceId}
      />
      <LevelSelect
        id={`${baseId}-ward`}
        level="ward"
        parentId={current.provinceId}
        enabled={Boolean(current.provinceId)}
        value={current.wardId}
        onSelect={(id) => onChange({ provinceId: current.provinceId, wardId: id })}
        required={requiredLevel === 'ward'}
        disabled={disabled}
        error={errors.wardId}
      />
    </fieldset>
  );
}
