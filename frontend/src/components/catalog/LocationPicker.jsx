import { useId } from 'react';
import vi from '../../i18n/vi';
import { useCatalog } from './catalogCache';

const LEVELS = ['province', 'district', 'ward'];
const KEYS = { province: 'provinceId', district: 'districtId', ward: 'wardId' };

/** Một ô chọn cấp hành chính */
function LevelSelect({ id, level, parentId, enabled, value, onSelect, required, disabled, error }) {
  const label = vi.catalog.locations.levels[level];
  const params = level === 'province' ? {} : { parentId };
  const { items, loading, error: loadError, retry } = useCatalog('locations', params, enabled);
  const placeholder = !enabled
    ? vi.pickers.chooseParentFirst(vi.catalog.locations.levels[LEVELS[LEVELS.indexOf(level) - 1]])
    : loading
      ? vi.pickers.loading
      : vi.pickers.choose(label);

  return (
    <div className="col-12 col-md-4">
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
 * Chọn khu vực 3 cấp: Tỉnh/Thành phố → Quận/Huyện → Phường/Xã.
 * Đổi tỉnh thì xoá quận và phường; đổi quận thì xoá phường.
 *
 * @param {object} props
 * @param {{ provinceId: number|null, districtId: number|null, wardId: number|null }} props.value
 * @param {(value: { provinceId, districtId, wardId }) => void} props.onChange
 * @param {'province'|'district'|'ward'} [props.requiredLevel='province']  Bắt buộc chọn tới cấp này
 * @param {boolean} [props.disabled]
 * @param {{ provinceId?: string, districtId?: string, wardId?: string }} [props.errors]  Lỗi từng ô
 */
export default function LocationPicker({ value, onChange, requiredLevel = 'province', disabled, errors = {} }) {
  const baseId = useId();
  const current = { provinceId: null, districtId: null, wardId: null, ...value };
  const requiredIndex = LEVELS.indexOf(requiredLevel);

  const select = (level) => (id) => {
    if (level === 'province') onChange({ provinceId: id, districtId: null, wardId: null });
    else if (level === 'district') onChange({ ...current, districtId: id, wardId: null });
    else onChange({ ...current, wardId: id });
  };

  return (
    <fieldset className="row g-3">
      <legend className="visually-hidden">{vi.catalog.types.locations.tab}</legend>
      <LevelSelect
        id={`${baseId}-province`}
        level="province"
        enabled
        value={current.provinceId}
        onSelect={select('province')}
        required={requiredIndex >= 0}
        disabled={disabled}
        error={errors.provinceId}
      />
      <LevelSelect
        id={`${baseId}-district`}
        level="district"
        parentId={current.provinceId}
        enabled={Boolean(current.provinceId)}
        value={current.districtId}
        onSelect={select('district')}
        required={requiredIndex >= 1}
        disabled={disabled}
        error={errors[KEYS.district]}
      />
      <LevelSelect
        id={`${baseId}-ward`}
        level="ward"
        parentId={current.districtId}
        enabled={Boolean(current.districtId)}
        value={current.wardId}
        onSelect={select('ward')}
        required={requiredIndex >= 2}
        disabled={disabled}
        error={errors[KEYS.ward]}
      />
    </fieldset>
  );
}
