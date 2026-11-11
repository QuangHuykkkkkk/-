import { useCatalog } from './catalogCache';

/**
 * Tên đầy đủ của khu vực đã chọn: "Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh".
 * Dùng cache danh mục công khai (không gọi lại API nếu LocationPicker đã tải).
 * @param {{ provinceId?: number|null, districtId?: number|null, wardId?: number|null }} value
 * @returns {string}
 */
export default function useLocationLabel(value = {}) {
  const provinces = useCatalog('locations', {}, true);
  const districts = useCatalog('locations', { parentId: value.provinceId ?? '' }, Boolean(value.provinceId));
  const wards = useCatalog('locations', { parentId: value.districtId ?? '' }, Boolean(value.districtId));

  const name = (list, id) => (id ? list.items.find((x) => x.id === id)?.name : null);
  return [name(wards, value.wardId), name(districts, value.districtId), name(provinces, value.provinceId)]
    .filter(Boolean)
    .join(', ');
}
