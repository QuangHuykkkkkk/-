import { useId } from 'react';
import vi from '../../i18n/vi';
import { useCatalog } from './catalogCache';

const t = vi.jobSearch;

/**
 * Chọn khu vực rút gọn cho tìm kiếm: tỉnh/thành → phường/xã (không bắt buộc).
 * @param {object} props
 * @param {number|null} props.province
 * @param {number|null} props.ward
 * @param {(value: { province: number|null, ward: number|null }) => void} props.onChange
 * @param {boolean} [props.withWard=true]
 * @param {boolean} [props.hiddenLabels=false]  Ẩn nhãn (vẫn đọc được bằng trình đọc màn hình)
 * @param {string} [props.size]  'lg' → form-select-lg
 */
export default function AreaSelect({ province, ward, onChange, withWard = true, hiddenLabels = false, size }) {
  const baseId = useId();
  const provinces = useCatalog('locations');
  const wards = useCatalog('locations', { parentId: province ?? '' }, Boolean(province && withWard));
  const sizeClass = size === 'lg' ? 'form-select-lg' : '';
  const labelClass = hiddenLabels ? 'visually-hidden' : 'form-label small fw-medium';

  return (
    <div className="d-flex gap-2 flex-wrap flex-sm-nowrap w-100">
      <div className="flex-fill">
        <label htmlFor={`${baseId}-p`} className={labelClass}>
          {t.province}
        </label>
        <select
          id={`${baseId}-p`}
          className={`form-select ${sizeClass}`}
          value={province ?? ''}
          onChange={(e) => onChange({ province: e.target.value ? Number(e.target.value) : null, ward: null })}
        >
          <option value="">{t.allProvinces}</option>
          {provinces.items.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      {withWard && (
        <div className="flex-fill">
          <label htmlFor={`${baseId}-w`} className={labelClass}>
            {t.ward}
          </label>
          <select
            id={`${baseId}-w`}
            className={`form-select ${sizeClass}`}
            value={ward ?? ''}
            disabled={!province || !wards.items.length}
            onChange={(e) => onChange({ province, ward: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">{t.allWards}</option>
            {wards.items.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
