import prisma from '../config/prisma.js';

/**
 * Bộ nhớ đệm danh mục ít thay đổi (khu vực, ngành, loại hình) để dựng tên / chuỗi địa chỉ nhanh.
 * Admin thêm/sửa danh mục → gọi invalidateCatalogLookup() (catalog.service tự gọi).
 * Chỉ dùng để TRA CỨU tên và quan hệ cha–con; không dùng để kiểm tra "đang dùng" khi ghi dữ liệu.
 */

let cachePromise = null;

const load = async () => {
  const [locations, industries, jobTypes] = await Promise.all([
    prisma.location.findMany({ select: { id: true, code: true, name: true, level: true, parentId: true, isActive: true } }),
    prisma.industry.findMany({ select: { id: true, name: true, parentId: true, isActive: true } }),
    prisma.jobType.findMany({ select: { id: true, code: true, name: true, isActive: true } }),
  ]);
  return {
    locations: new Map(locations.map((x) => [x.id, x])),
    industries: new Map(industries.map((x) => [x.id, x])),
    jobTypes: new Map(jobTypes.map((x) => [x.id, x])),
  };
};

export const getCatalogLookup = () => {
  if (!cachePromise) {
    cachePromise = load().catch((error) => {
      cachePromise = null;
      throw error;
    });
  }
  return cachePromise;
};

export const invalidateCatalogLookup = () => {
  cachePromise = null;
};

const EMPTY_CHAIN = Object.freeze({ provinceId: null, districtId: null, wardId: null });

/**
 * Dựng { provinceId, districtId, wardId } từ id sâu nhất (tra cha trong CSDL, không tin dữ liệu client).
 * @param {Map} locations
 * @param {number|null} id
 */
export const chainFromId = (locations, id) => {
  const chain = { ...EMPTY_CHAIN };
  let node = id ? locations.get(id) : null;
  for (let guard = 0; node && guard < 3; guard += 1) {
    if (node.level === 'WARD') chain.wardId = node.id;
    else if (node.level === 'DISTRICT') chain.districtId = node.id;
    else chain.provinceId = node.id;
    node = node.parentId ? locations.get(node.parentId) : null;
  }
  return chain;
};

/** Giá trị LocationPicker { provinceId, districtId, wardId } → chuỗi đã kiểm tra trong CSDL (lấy id sâu nhất) */
export const normalizeChain = (locations, value = {}) =>
  chainFromId(locations, value?.wardId ?? value?.districtId ?? value?.provinceId ?? null);

/** { ward, district, province } — tên từng cấp */
export const chainNames = (locations, chain = {}) => ({
  province: locations.get(chain.provinceId)?.name ?? null,
  district: locations.get(chain.districtId)?.name ?? null,
  ward: locations.get(chain.wardId)?.name ?? null,
});

/** "Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh" */
export const describeChain = (locations, chain = {}) => {
  const names = chainNames(locations, chain);
  return [names.ward, names.district, names.province].filter(Boolean).join(', ');
};

/** Địa chỉ đầy đủ: "12 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh" */
export const fullAddress = (locations, addressLine, chain) =>
  [addressLine, describeChain(locations, chain)].filter(Boolean).join(', ');
