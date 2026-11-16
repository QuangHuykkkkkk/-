import { useId } from 'react';
import vi from '../../i18n/vi';
import { useCatalog } from './catalogCache';

const t = vi.jobSearch;

/**
 * Chọn khu vực rút gọn cho tìm kiếm: tỉnh/thành → quận/huyện (không bắt buộc).
 * @param {object} props
 * @param {number|null} props.province
 * @param {number|null} props.district
 * @param {(value: { province: number|null, district: number|null }) => void} props.onChange
 * @param {boolean} [props.withDistrict=true]
 * @param {boolean} [props.hiddenLabels=false]  Ẩn nhãn (vẫn đọc được bằng trình đọc màn hình)
 * @param {string} [props.size]  'lg' → form-select-lg
 */
export default function AreaSelect({ province, district, onChange, withDistrict = true, hiddenLabels = false, size }) {
  const baseId = useId();
  const provinces = useCatalog('locations');
  const districts = useCatalog('locations', { parentId: province ?? '' }, Boolean(province && withDistrict));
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
          onChange={(e) => onChange({ province: e.target.value ? Number(e.target.value) : null, district: null })}
        >
          <option value="">{t.allProvinces}</option>
          {provinces.items.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      {withDistrict && (
        <div className="flex-fill">
          <label htmlFor={`${baseId}-d`} className={labelClass}>
            {t.district}
          </label>
          <select
            id={`${baseId}-d`}
            className={`form-select ${sizeClass}`}
            value={district ?? ''}
            disabled={!province || !districts.items.length}
            onChange={(e) => onChange({ province, district: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">{t.allDistricts}</option>
            {districts.items.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
