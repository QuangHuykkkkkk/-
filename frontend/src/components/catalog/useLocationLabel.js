import { useCatalog } from './catalogCache';

/**
 * Tên đầy đủ của khu vực đã chọn: "Phường Bến Thành, TP. Hồ Chí Minh".
 * Dùng cache danh mục công khai (không gọi lại API nếu LocationPicker đã tải).
 * @param {{ provinceId?: number|null, wardId?: number|null }} value
 * @returns {string}
 */
export default function useLocationLabel(value = {}) {
  const provinces = useCatalog('locations', {}, true);
  const wards = useCatalog('locations', { parentId: value.provinceId ?? '' }, Boolean(value.provinceId && value.wardId));

  const name = (list, id) => (id ? list.items.find((x) => x.id === id)?.name : null);
  return [name(wards, value.wardId), name(provinces, value.provinceId)].filter(Boolean).join(', ');
}
