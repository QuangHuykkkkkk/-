import { invalidateCatalogLookup } from '../../services/catalogLookup.js';
import ApiError from '../../utils/ApiError.js';
import { LOCATION_LEVELS } from '../../utils/enums.js';
import {
  assertValid,
  isUniqueViolation,
  notFound,
  paginate,
  parsePaging,
  toId,
  validationError,
  versionConflict,
} from '../../utils/http.js';
import { normalizeText, toSlug } from '../../utils/text.js';
import * as repo from './catalog.repository.js';
import { CATALOG_TYPES, LOCATION_CODE_REGEX, validateCatalogBody } from './catalog.validation.js';

/**
 * Danh mục (Đợt 1 — Bước 1).
 * Không có xoá: chỉ bật/tắt isActive. Mục đã tắt vẫn giữ tên trên các tin cũ nhưng không hiện trong form mới.
 */

const typeConfig = (type) => {
  const config = CATALOG_TYPES[type];
  if (!config) throw notFound('Loại danh mục không tồn tại');
  return config;
};

const num = (value) => (value === null || value === undefined ? null : Number(value));
const byName = (a, b) => a.name.localeCompare(b.name, 'vi');

// ---------------- Trình bày ----------------

const presenter = async (type, rows) => {
  const usage = await repo.usageCounts(type);
  const count = (key, id) => usage[key]?.get(id) ?? 0;
  const children = ['industries', 'locations'].includes(type) ? await repo.childCounts(CATALOG_TYPES[type].model) : null;
  const names = type === 'industries' ? new Map(rows.map((r) => [r.id, r.name])) : null;

  return (row) => {
    const base = { id: row.id, name: row.name, isActive: row.isActive, version: row.version };
    switch (type) {
      case 'industries':
        return {
          ...base,
          parentId: row.parentId,
          parentName: row.parentId ? names.get(row.parentId) ?? null : null,
          sortOrder: row.sortOrder,
          childCount: children.get(row.id) ?? 0,
          jobCount: count('jobCount', row.id),
        };
      case 'skills':
        return { ...base, jobCount: count('jobCount', row.id), studentCount: count('studentCount', row.id) };
      case 'job-types':
        return { ...base, code: row.code, jobCount: count('jobCount', row.id) };
      case 'report-reasons':
        return { ...base, code: row.code, severity: row.severity, usageCount: count('usageCount', row.id) };
      case 'locations':
        return {
          ...base,
          code: row.code,
          level: row.level.toLowerCase(),
          parentId: row.parentId,
          lat: num(row.lat),
          lng: num(row.lng),
          childCount: children.get(row.id) ?? 0,
          usageCount: count('usageCount', row.id),
        };
      default:
        return { ...base, code: row.code, usageCount: 0 };
    }
  };
};

/** Ngành nghề: cha (theo thứ tự hiển thị), ngay sau là các con */
const treeOrder = (items) => {
  const order = (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || byName(a, b);
  const ids = new Set(items.map((x) => x.id));
  const roots = items.filter((x) => !x.parentId || !ids.has(x.parentId)).sort(order);
  return roots.flatMap((root) => [root, ...items.filter((x) => x.parentId === root.id).sort(order)]);
};

const sortRows = (type, rows) => {
  if (type === 'industries') return treeOrder(rows);
  // Tỉnh/thành theo mã (Bắc → Nam); phường/xã theo tên (một tỉnh có tới hơn 100 phường/xã)
  if (type === 'locations') {
    return [...rows].sort((a, b) =>
      a.level === 'PROVINCE' && b.level === 'PROVINCE' ? a.code.localeCompare(b.code) : a.name.localeCompare(b.name, 'vi'),
    );
  }
  if (type === 'report-reasons') return [...rows].sort((a, b) => b.severity - a.severity || byName(a, b));
  return [...rows].sort(byName);
};

// ---------------- Trùng tên (không phân biệt dấu / hoa thường) ----------------

const findDuplicateName = async (type, name, { excludeId = null, parentId = null } = {}) => {
  const { model } = CATALOG_TYPES[type];
  const target = normalizeText(name);
  if (!target) return null;
  // Khu vực: chỉ tính trùng trong cùng cấp cha
  const rows = await repo.findAll(model, type === 'locations' ? { parentId } : {});
  return rows.find((row) => row.id !== excludeId && normalizeText(row.name) === target) ?? null;
};

const duplicateNameError = (match) =>
  new ApiError(409, 'DUPLICATE_NAME', 'Tên đã tồn tại', {
    fields: { name: `Đã có "${match.name}" (khác dấu/hoa thường)` },
    match: { id: match.id, name: match.name },
  });

// ---------------- Admin ----------------

/** GET /admin/catalog/:type?q=&status=&page=&pageSize=&parentId=&level= */
export const adminList = async (type, query) => {
  const { model } = typeConfig(type);
  const where = {};
  if (type === 'locations') where.parentId = toId(query.parentId);
  if (type === 'industries' && String(query.level) === '1') where.parentId = null;
  if (query.status === 'active') where.isActive = true;
  if (query.status === 'inactive') where.isActive = false;

  // Lấy cả bảng tên cha để hiện "Ngành cha" kể cả khi lọc
  let rows = await repo.findAll(model, where);
  const allRows = type === 'industries' && Object.keys(where).length ? await repo.findAll(model) : rows;

  const q = normalizeText(query.q ?? '');
  if (q) {
    const rawQ = String(query.q).trim().toLowerCase();
    rows = rows.filter((row) => normalizeText(row.name).includes(q) || (row.code && row.code.toLowerCase().includes(rawQ)));
  }

  const present = await presenter(type, allRows);
  const paging = parsePaging(query, { defaultSize: 20, maxSize: 500 });
  const page = paginate(sortRows(type, rows), paging);
  return { ...page, items: page.items.map(present) };
};

/** GET /admin/catalog/:type/check-name?name=&excludeId=&parentId= */
export const checkName = async (type, query) => {
  typeConfig(type);
  const match = await findDuplicateName(type, query.name ?? '', {
    excludeId: toId(query.excludeId),
    parentId: toId(query.parentId),
  });
  return match ? { duplicate: true, match: { id: match.id, name: match.name } } : { duplicate: false };
};

/** Kiểm tra ngành cha: phải là ngành cấp 1, không phải chính nó, ngành đang có con thì không thành ngành con */
const checkIndustryParent = async (parentId, existing) => {
  if (parentId === null) return null;
  const parent = await repo.findById('industry', parentId);
  if (!parent || parent.parentId) return 'Ngành cha phải là ngành cấp 1';
  if (existing && parent.id === existing.id) return 'Không thể chọn chính ngành này làm ngành cha';
  if (existing) {
    const children = await repo.childCounts('industry');
    if (children.get(existing.id)) return 'Ngành đang có ngành con nên không thể làm ngành con';
  }
  return null;
};

/** Dữ liệu ghi CSDL từ body (chỉ các trường được phép) */
const pickData = (type, body) => {
  const data = {};
  if (body.name !== undefined) data.name = String(body.name).trim();
  if (body.isActive !== undefined) data.isActive = body.isActive;
  if (type === 'industries' && body.sortOrder !== undefined) data.sortOrder = Number(body.sortOrder) || 0;
  if (type === 'report-reasons' && body.severity !== undefined) data.severity = Number(body.severity);
  if (type === 'locations') {
    for (const key of ['lat', 'lng']) {
      if (body[key] !== undefined) data[key] = body[key] === '' || body[key] === null ? null : Number(body[key]);
    }
  }
  if (CATALOG_TYPES[type].hasSlug && data.name) data.slug = toSlug(data.name) || `muc-${Date.now()}`;
  return data;
};

/** Ghi CSDL; slug trùng (ví dụ "C++" và "C") → thêm hậu tố */
const withSlugRetry = async (type, write, data) => {
  try {
    return await write(data);
  } catch (error) {
    const target = String(error?.meta?.target ?? '');
    if (isUniqueViolation(error) && CATALOG_TYPES[type].hasSlug && target.includes('slug')) {
      return write({ ...data, slug: `${data.slug}-${Date.now().toString(36)}` });
    }
    if (isUniqueViolation(error) && target.includes('name')) {
      throw new ApiError(409, 'DUPLICATE_NAME', 'Tên đã tồn tại', { fields: { name: 'Tên này đã tồn tại' } });
    }
    if (isUniqueViolation(error) && target.includes('code')) {
      throw new ApiError(409, 'DUPLICATE_CODE', 'Mã đã tồn tại', { fields: { code: 'Mã này đã được dùng' } });
    }
    throw error;
  }
};

const presentOne = async (type, row) => {
  const { model } = CATALOG_TYPES[type];
  const present = await presenter(type, type === 'industries' ? await repo.findAll(model) : [row]);
  return present(row);
};

/** POST /admin/catalog/:type */
export const create = async (type, body) => {
  const { model, hasCode } = typeConfig(type);
  assertValid(validateCatalogBody(type, body, { isCreate: true }));

  const parentId = toId(body.parentId);
  const data = { ...pickData(type, body), isActive: body.isActive ?? true };

  if (type === 'industries') {
    const message = await checkIndustryParent(parentId, null);
    if (message) throw validationError({ parentId: message });
    data.parentId = parentId;
  }
  if (type === 'report-reasons') data.severity = Number(body.severity ?? 1);
  if (type === 'locations') {
    const parent = parentId ? await repo.findById('location', parentId) : null;
    if (parentId && (!parent || parent.level === 'WARD')) throw validationError({ parentId: 'Cấp cha không hợp lệ' });
    data.parentId = parentId;
    data.level = parent ? LOCATION_LEVELS[LOCATION_LEVELS.indexOf(parent.level.toLowerCase()) + 1].toUpperCase() : 'PROVINCE';
  }

  const duplicate = await findDuplicateName(type, data.name, { parentId });
  if (duplicate) throw duplicateNameError(duplicate);
  if (hasCode) {
    data.code = String(body.code).trim();
    if (await repo.findByCode(model, data.code)) {
      throw new ApiError(409, 'DUPLICATE_CODE', 'Mã đã tồn tại', { fields: { code: 'Mã này đã được dùng' } });
    }
  }

  const row = await withSlugRetry(type, (d) => repo.create(model, d), data);
  invalidateCatalogLookup();
  return presentOne(type, row);
};

/** PATCH /admin/catalog/:type/:id { ..., version } */
export const update = async (type, idParam, body) => {
  const { model } = typeConfig(type);
  const id = toId(idParam);
  const existing = id ? await repo.findById(model, id) : null;
  if (!existing) throw notFound('Không tìm thấy mục này');

  if (!Number.isInteger(Number(body.version))) throw validationError({ version: 'Thiếu version' });
  if (Number(body.version) !== existing.version) throw versionConflict(existing.version);
  if (body.code !== undefined && body.code !== existing.code) {
    throw validationError({ code: 'Mã không thể thay đổi sau khi tạo' }, 'Không thể sửa mã');
  }
  assertValid(validateCatalogBody(type, body, { isCreate: false }));

  const data = pickData(type, body);
  if (type === 'industries' && body.parentId !== undefined) {
    const parentId = toId(body.parentId);
    const message = await checkIndustryParent(parentId, existing);
    if (message) throw validationError({ parentId: message });
    data.parentId = parentId;
  }
  if (data.name !== undefined) {
    const duplicate = await findDuplicateName(type, data.name, { excludeId: existing.id, parentId: existing.parentId ?? null });
    if (duplicate) throw duplicateNameError(duplicate);
  }

  const count = await withSlugRetry(type, (d) => repo.updateWithVersion(model, existing.id, existing.version, d), data);
  if (!count) throw versionConflict((await repo.findById(model, existing.id))?.version);

  invalidateCatalogLookup();
  return presentOne(type, await repo.findById(model, existing.id));
};

// ---------------- Nhập khu vực từ CSV ----------------

/** Tách CSV đơn giản (hỗ trợ ô có dấu ngoặc kép) */
const parseCsv = (text) =>
  text
    .replace(/^﻿/, '')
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

/**
 * POST /admin/catalog/locations/import (multipart: file) — cột code,name,parent_code,level.
 * Mã cha có thể nằm trong CSDL hoặc ở dòng phía trên của cùng tệp. dryRun=true → chỉ kiểm tra, không ghi.
 * @returns {{ valid, invalid, errors: { line, code, message }[], imported: boolean }}
 */
export const importLocations = async ({ file, dryRun }) => {
  if (!file) throw validationError({ file: 'Vui lòng chọn file CSV' }, 'Thiếu file');
  const [header, ...rows] = parseCsv(file.buffer.toString('utf8'));
  if (!header || header.map((h) => h.toLowerCase()).join(',') !== 'code,name,parent_code,level') {
    throw new ApiError(400, 'INVALID_CSV', 'Dòng tiêu đề phải là: code,name,parent_code,level');
  }

  /** code → { level, id? , pending? } */
  const known = new Map((await repo.allLocationCodes()).map((x) => [x.code, { id: x.id, level: x.level.toLowerCase() }]));
  const errors = [];
  const accepted = [];

  rows.forEach(([code = '', name = '', parentCode = '', level = ''], index) => {
    const line = index + 2;
    const lvl = level.toLowerCase();
    const parent = parentCode ? known.get(parentCode) : null;
    let message = '';
    if (!LOCATION_CODE_REGEX.test(code)) message = 'Mã phải là chữ số (tối đa 10 số)';
    else if (known.has(code)) message = `Mã ${code} đã tồn tại`;
    else if (!name) message = 'Thiếu tên';
    else if (name.length > 150) message = 'Tên tối đa 150 ký tự';
    else if (!LOCATION_LEVELS.includes(lvl)) message = 'Cấp phải là province hoặc ward';
    else if (lvl === 'province' && parentCode) message = 'Tỉnh/thành không có mã cha';
    else if (lvl !== 'province' && !parent) message = `Không tìm thấy mã cha ${parentCode || '(trống)'}`;
    else if (parent && LOCATION_LEVELS.indexOf(parent.level) !== LOCATION_LEVELS.indexOf(lvl) - 1) message = 'Cấp cha không khớp';

    if (message) {
      errors.push({ line, code, message });
      return;
    }
    known.set(code, { level: lvl, pending: true });
    accepted.push({ code, name, parentCode: parentCode || null, level: lvl });
  });

  if (!dryRun && accepted.length) {
    // Ghi theo cấp: tỉnh → phường/xã (cấp con cần id của cấp cha vừa tạo)
    for (const level of LOCATION_LEVELS) {
      const batch = accepted.filter((row) => row.level === level);
      if (!batch.length) continue;
      const ids = new Map((await repo.allLocationCodes()).map((x) => [x.code, x.id]));
      await repo.createManyLocations(
        batch.map((row) => ({
          code: row.code,
          name: row.name,
          level: level.toUpperCase(),
          parentId: row.parentCode ? ids.get(row.parentCode) : null,
        })),
      );
    }
    invalidateCatalogLookup();
  }

  return { valid: accepted.length, invalid: errors.length, errors, imported: !dryRun };
};

// ---------------- Công khai (dùng cho form) ----------------

/** GET /catalog/:type?parentId=&q= — chỉ các mục đang dùng */
export const publicList = async (type, query) => {
  const { model } = typeConfig(type);
  const where = { isActive: true };
  if (type === 'locations') where.parentId = toId(query.parentId);

  let rows = await repo.findAll(model, where);
  if (type === 'industries') {
    // Ngành con chỉ hiện khi ngành cha còn dùng
    const activeIds = new Set(rows.map((r) => r.id));
    rows = rows.filter((r) => !r.parentId || activeIds.has(r.parentId));
  }
  const q = normalizeText(query.q ?? '');
  if (q) rows = rows.filter((r) => normalizeText(r.name).includes(q));

  let sorted = sortRows(type, rows);
  if (type === 'skills' && query.q !== undefined) sorted = sorted.slice(0, 20);

  return {
    items: sorted.map((r) => ({
      id: r.id,
      name: r.name,
      code: r.code,
      parentId: r.parentId,
      level: r.level?.toLowerCase(),
      severity: r.severity,
    })),
  };
};
