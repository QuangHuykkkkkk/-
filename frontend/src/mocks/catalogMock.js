import { toSlug } from '../utils/slug';
import {
  seedDocumentTypes,
  seedIndustries,
  seedJobTypes,
  seedLocations,
  seedReportReasons,
  seedSkills,
} from './catalogData';

/**
 * Giả lập API danh mục (Đợt 1 — Bước 1).
 *
 *   GET    /admin/catalog/:type?q=&status=&page=&pageSize=&parentId=&level=  → { items, total }
 *   POST   /admin/catalog/:type                     → 201 item | 409 DUPLICATE_NAME / DUPLICATE_CODE
 *   PATCH  /admin/catalog/:type/:id { ..., version } → item | 409 VERSION_CONFLICT
 *   GET    /admin/catalog/:type/check-name?name=&excludeId=&parentId= → { duplicate, match? }
 *   POST   /admin/catalog/locations/import (multipart) → { valid, invalid, errors[] }
 *   GET    /catalog/:type?active=true&parentId=&q=   → { items }
 *
 * Tình huống thử lỗi:
 *   - Tìm kiếm "loi" ở trang quản trị → 500 (hiện alert + "Thử lại").
 *   - Ngành "Bán hàng": lần lưu đầu tiên luôn gặp 409 VERSION_CONFLICT (giả lập admin khác vừa sửa).
 *
 * Mỗi handler trả { status, data }; mockAdapter.js chuyển thành response Axios.
 */

const db = {
  industries: seedIndustries(),
  skills: seedSkills(),
  'job-types': seedJobTypes(),
  'verification-document-types': seedDocumentTypes(),
  'report-reasons': seedReportReasons(),
  locations: seedLocations(),
};

const TYPES_WITH_CODE = ['job-types', 'verification-document-types', 'report-reasons', 'locations'];
const CODE_REGEX = /^[a-z0-9_]+$/;
const LOCATION_CODE_REGEX = /^\d{1,10}$/;
const LEVELS = ['province', 'district', 'ward'];

let nextId = 10000;

const norm = (text = '') => toSlug(text).replace(/-/g, ' ');
const ok = (data, status = 200) => ({ status, data });
const fail = (status, code, message, extra = {}) => ({ status, data: { success: false, code, message, ...extra } });
const toId = (value) => (value === undefined || value === null || value === '' ? null : Number(value));

const listOf = (type) => db[type];
const findById = (type, id) => db[type]?.find((x) => x.id === Number(id));
const childrenOf = (type, parentId) => db[type].filter((x) => x.parentId === parentId);

/** "Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh" từ { provinceId, districtId, wardId } — dùng bởi mock khác */
export const describeLocation = (location = {}) =>
  [location.wardId, location.districtId, location.provinceId]
    .map((id) => (id ? findById('locations', id)?.name : null))
    .filter(Boolean)
    .join(', ');

/** Tên một khu vực theo id */
export const locationName = (id) => (id ? findById('locations', id)?.name ?? null : null);

/** Tìm id khu vực theo mã đơn vị hành chính (dùng cho dữ liệu seed) */
export const locationIdByCode = (code) => db.locations.find((x) => x.code === code)?.id ?? null;

/** Tên ngành theo id */
export const industryName = (id) => (id ? findById('industries', id)?.name ?? null : null);

/** Tra id theo tên / mã (dùng cho dữ liệu seed của mock khác) */
export const industryIdByName = (name) => db.industries.find((x) => x.name === name)?.id ?? null;
export const jobTypeIdByCode = (code) => db['job-types'].find((x) => x.code === code)?.id ?? null;
export const skillsByNames = (entries) =>
  entries
    .map(([name, isRequired = true]) => {
      const skill = db.skills.find((x) => x.name === name);
      return skill ? { id: skill.id, name: skill.name, isRequired } : null;
    })
    .filter(Boolean);

/** Bổ sung trường dẫn xuất để hiển thị */
const present = (type, entry) => {
  const result = { ...entry };
  delete result.conflictOnce;
  if (type === 'industries') {
    result.parentName = entry.parentId ? findById(type, entry.parentId)?.name ?? null : null;
    result.childCount = childrenOf(type, entry.id).length;
  }
  if (type === 'locations') result.childCount = childrenOf(type, entry.id).length;
  return result;
};

/** Ngành nghề: sắp theo cây — cha (theo thứ tự hiển thị), ngay sau là các con */
const treeOrder = (items) => {
  const byOrder = (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name, 'vi');
  const ids = new Set(items.map((x) => x.id));
  const roots = items.filter((x) => !x.parentId || !ids.has(x.parentId)).sort(byOrder);
  return roots.flatMap((root) => [root, ...items.filter((x) => x.parentId === root.id).sort(byOrder)]);
};

const sortItems = (type, items) => {
  if (type === 'industries') return treeOrder(items);
  if (type === 'locations') return [...items].sort((a, b) => a.code.localeCompare(b.code));
  if (type === 'report-reasons') return [...items].sort((a, b) => b.severity - a.severity || a.name.localeCompare(b.name, 'vi'));
  return [...items].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
};

const findDuplicateName = (type, name, { excludeId, parentId } = {}) => {
  const target = norm(name);
  return listOf(type).find(
    (x) =>
      x.id !== excludeId &&
      norm(x.name) === target &&
      // Khu vực: chỉ tính trùng trong cùng cấp cha
      (type !== 'locations' || x.parentId === (parentId ?? null)),
  );
};

/** Kiểm tra dữ liệu, trả { fields } nếu lỗi */
const validate = (type, body, existing) => {
  const fields = {};
  const name = String(body.name ?? existing?.name ?? '').trim();
  if (!name) fields.name = 'Vui lòng nhập tên';
  else if (name.length > 100) fields.name = 'Tên tối đa 100 ký tự';

  if (TYPES_WITH_CODE.includes(type) && !existing) {
    const code = String(body.code ?? '').trim();
    const regex = type === 'locations' ? LOCATION_CODE_REGEX : CODE_REGEX;
    if (!code) fields.code = 'Vui lòng nhập mã';
    else if (!regex.test(code)) {
      fields.code = type === 'locations' ? 'Mã đơn vị hành chính chỉ gồm chữ số' : 'Mã chỉ gồm chữ thường, số và dấu _';
    }
  }

  if (type === 'industries' && body.parentId !== undefined && body.parentId !== null) {
    const parent = findById(type, body.parentId);
    if (!parent || parent.parentId) fields.parentId = 'Ngành cha phải là ngành cấp 1';
    else if (existing && parent.id === existing.id) fields.parentId = 'Không thể chọn chính ngành này làm ngành cha';
    else if (existing && childrenOf(type, existing.id).length) fields.parentId = 'Ngành đang có ngành con nên không thể làm ngành con';
  }

  if (type === 'report-reasons' && body.severity !== undefined && ![1, 2, 3].includes(Number(body.severity))) {
    fields.severity = 'Mức nghiêm trọng từ 1 đến 3';
  }

  if (type === 'locations') {
    for (const [key, min, max] of [['lat', -90, 90], ['lng', -180, 180]]) {
      const value = body[key];
      if (value !== undefined && value !== null && value !== '' && !(Number(value) >= min && Number(value) <= max)) {
        fields[key] = key === 'lat' ? 'Vĩ độ từ -90 đến 90' : 'Kinh độ từ -180 đến 180';
      }
    }
  }
  return fields;
};

const pickFields = (type, body) => {
  const data = {};
  if (body.name !== undefined) data.name = String(body.name).trim();
  if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);
  if (type === 'industries') {
    if (body.parentId !== undefined) data.parentId = toId(body.parentId);
    if (body.sortOrder !== undefined) data.sortOrder = Number(body.sortOrder) || 0;
  }
  if (type === 'report-reasons' && body.severity !== undefined) data.severity = Number(body.severity);
  if (type === 'locations') {
    if (body.lat !== undefined) data.lat = body.lat === '' || body.lat === null ? null : Number(body.lat);
    if (body.lng !== undefined) data.lng = body.lng === '' || body.lng === null ? null : Number(body.lng);
  }
  return data;
};

// ------------------------------------------------------------------ handlers

const adminList = ({ params, query }) => {
  const { type } = params;
  if (!db[type]) return fail(404, 'NOT_FOUND', 'Loại danh mục không tồn tại');
  if (norm(query.q ?? '') === 'loi') return fail(500, 'INTERNAL_ERROR', 'Lỗi máy chủ (giả lập)');

  let items = listOf(type);
  if (type === 'locations') items = items.filter((x) => x.parentId === toId(query.parentId));
  if (type === 'industries' && String(query.level) === '1') items = items.filter((x) => !x.parentId);
  if (query.status === 'active') items = items.filter((x) => x.isActive);
  if (query.status === 'inactive') items = items.filter((x) => !x.isActive);
  if (query.q) {
    const q = norm(query.q);
    items = items.filter((x) => norm(x.name).includes(q) || (x.code && x.code.includes(String(query.q).trim().toLowerCase())));
  }

  const sorted = sortItems(type, items);
  const pageSize = Math.min(Number(query.pageSize) || 20, 500);
  const page = Math.max(Number(query.page) || 1, 1);
  return ok({
    items: sorted.slice((page - 1) * pageSize, page * pageSize).map((x) => present(type, x)),
    total: sorted.length,
    page,
    pageSize,
  });
};

const checkName = ({ params, query }) => {
  const match = findDuplicateName(params.type, query.name ?? '', {
    excludeId: toId(query.excludeId),
    parentId: toId(query.parentId),
  });
  return ok(match ? { duplicate: true, match: { id: match.id, name: match.name } } : { duplicate: false });
};

const create = ({ params, body }) => {
  const { type } = params;
  if (!db[type]) return fail(404, 'NOT_FOUND', 'Loại danh mục không tồn tại');

  const fields = validate(type, body);
  if (Object.keys(fields).length) return fail(400, 'VALIDATION_ERROR', Object.values(fields)[0], { fields });

  const parentId = toId(body.parentId);
  const duplicate = findDuplicateName(type, body.name, { parentId });
  if (duplicate) {
    return fail(409, 'DUPLICATE_NAME', 'Tên đã tồn tại', { fields: { name: `Đã có "${duplicate.name}"` } });
  }
  if (TYPES_WITH_CODE.includes(type) && listOf(type).some((x) => x.code === String(body.code).trim())) {
    return fail(409, 'DUPLICATE_CODE', 'Mã đã tồn tại', { fields: { code: 'Mã này đã được dùng' } });
  }

  const entry = {
    id: nextId++,
    version: 1,
    isActive: true,
    jobCount: 0,
    studentCount: 0,
    usageCount: 0,
    ...pickFields(type, body),
  };
  if (TYPES_WITH_CODE.includes(type)) entry.code = String(body.code).trim();
  if (type === 'industries') entry.parentId = parentId;
  if (type === 'report-reasons') entry.severity = Number(body.severity) || 1;
  if (type === 'locations') {
    const parent = parentId ? findById(type, parentId) : null;
    if (parentId && (!parent || parent.level === 'ward')) {
      return fail(400, 'VALIDATION_ERROR', 'Cấp cha không hợp lệ', { fields: { parentId: 'Cấp cha không hợp lệ' } });
    }
    entry.parentId = parentId;
    entry.level = parent ? LEVELS[LEVELS.indexOf(parent.level) + 1] : 'province';
    entry.lat = entry.lat ?? null;
    entry.lng = entry.lng ?? null;
  }
  db[type].push(entry);
  return ok(present(type, entry), 201);
};

const update = ({ params, body }) => {
  const { type, id } = params;
  const existing = findById(type, id);
  if (!existing) return fail(404, 'NOT_FOUND', 'Không tìm thấy mục này');

  if (existing.conflictOnce) {
    // Giả lập: một quản trị viên khác vừa sửa mục này
    delete existing.conflictOnce;
    existing.version += 1;
  }
  if (Number(body.version) !== existing.version) {
    return fail(409, 'VERSION_CONFLICT', 'Dữ liệu đã được người khác cập nhật', { currentVersion: existing.version });
  }
  if (body.code !== undefined && body.code !== existing.code) {
    return fail(400, 'VALIDATION_ERROR', 'Không thể sửa mã', { fields: { code: 'Mã không thể thay đổi sau khi tạo' } });
  }

  const fields = validate(type, body, existing);
  if (Object.keys(fields).length) return fail(400, 'VALIDATION_ERROR', Object.values(fields)[0], { fields });
  if (body.name !== undefined) {
    const duplicate = findDuplicateName(type, body.name, { excludeId: existing.id, parentId: existing.parentId });
    if (duplicate) {
      return fail(409, 'DUPLICATE_NAME', 'Tên đã tồn tại', { fields: { name: `Đã có "${duplicate.name}"` } });
    }
  }

  Object.assign(existing, pickFields(type, body), { version: existing.version + 1 });
  return ok(present(type, existing));
};

/** Tách CSV đơn giản (hỗ trợ ô có dấu ngoặc kép) */
const parseCsv = (text) =>
  text
    .replace(/^\s+/, '') // bỏ BOM / khoảng trắng đầu tệp
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const cells = [];
      let current = '';
      let quoted = false;
      for (let i = 0; i < line.length; i += 1) {
        const char = line[i];
        if (quoted && char === '"' && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else if (char === '"') quoted = !quoted;
        else if (char === ',' && !quoted) {
          cells.push(current.trim());
          current = '';
        } else current += char;
      }
      cells.push(current.trim());
      return cells;
    });

const importLocations = async ({ body, config }) => {
  const file = body instanceof FormData ? body.get('file') : null;
  if (!file) return fail(400, 'VALIDATION_ERROR', 'Thiếu file', { fields: { file: 'Vui lòng chọn file CSV' } });

  // Giả lập tiến trình tải lên
  for (const fraction of [0.25, 0.6, 1]) {
    await new Promise((r) => setTimeout(r, 120));
    config.onUploadProgress?.({ loaded: file.size * fraction, total: file.size, progress: fraction });
  }

  const [header, ...rows] = parseCsv(await file.text());
  if (!header || header.join(',').toLowerCase() !== 'code,name,parent_code,level') {
    return fail(400, 'INVALID_CSV', 'Dòng tiêu đề phải là: code,name,parent_code,level');
  }

  const errors = [];
  let valid = 0;
  const locations = db.locations;
  rows.forEach(([code = '', name = '', parentCode = '', level = ''], index) => {
    const line = index + 2;
    const parent = parentCode ? locations.find((x) => x.code === parentCode) : null;
    let message = '';
    if (!LOCATION_CODE_REGEX.test(code)) message = 'Mã phải là chữ số';
    else if (locations.some((x) => x.code === code)) message = `Mã ${code} đã tồn tại`;
    else if (!name) message = 'Thiếu tên';
    else if (!LEVELS.includes(level)) message = 'Cấp phải là province, district hoặc ward';
    else if (level !== 'province' && !parent) message = `Không tìm thấy mã cha ${parentCode || '(trống)'}`;
    else if (parent && LEVELS.indexOf(parent.level) !== LEVELS.indexOf(level) - 1) message = 'Cấp cha không khớp';
    if (message) {
      errors.push({ line, code, message });
      return;
    }
    locations.push({
      id: nextId++,
      version: 1,
      isActive: true,
      usageCount: 0,
      code,
      name,
      level,
      parentId: parent?.id ?? null,
      lat: null,
      lng: null,
    });
    valid += 1;
  });

  return ok({ valid, invalid: errors.length, errors });
};

const publicList = ({ params, query }) => {
  const { type } = params;
  if (!db[type]) return fail(404, 'NOT_FOUND', 'Loại danh mục không tồn tại');
  let items = listOf(type).filter((x) => x.isActive);
  if (type === 'locations') items = items.filter((x) => x.parentId === toId(query.parentId));
  if (type === 'industries') {
    // Ngành con chỉ hiện khi ngành cha còn dùng
    items = items.filter((x) => !x.parentId || findById(type, x.parentId)?.isActive);
  }
  if (query.q) {
    const q = norm(query.q);
    items = items.filter((x) => norm(x.name).includes(q));
  }
  const sorted = sortItems(type, items);
  const limited = type === 'skills' && query.q !== undefined ? sorted.slice(0, 20) : sorted;
  return ok({
    items: limited.map((x) => {
      const { id, name, code, parentId, level, severity, lat, lng } = x;
      return { id, name, code, parentId, level, severity, ...(type === 'locations' && lat != null ? { lat, lng } : {}) };
    }),
  });
};

/** Bảng định tuyến: thứ tự quan trọng (đường dẫn cụ thể đứng trước) */
export const catalogRoutes = [
  { method: 'GET', path: '/admin/catalog/:type/check-name', handler: checkName },
  { method: 'GET', path: '/admin/catalog/:type', handler: adminList },
  { method: 'POST', path: '/admin/catalog/locations/import', handler: importLocations },
  { method: 'POST', path: '/admin/catalog/:type', handler: create },
  { method: 'PATCH', path: '/admin/catalog/:type/:id', handler: update },
  { method: 'GET', path: '/catalog/:type', handler: publicList },
];
