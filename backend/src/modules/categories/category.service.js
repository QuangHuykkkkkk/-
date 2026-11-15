import ApiError from '../../utils/ApiError.js';
import { searchText } from '../../utils/pagination.js';
import { removeDiacritics } from '../../utils/vnText.js';
import * as categoryRepository from './category.repository.js';
import { CATEGORY_TYPES } from './category.validation.js';

/**
 * Admin quản lý danh mục dùng khi đăng tin / lập hồ sơ: ngành nghề, kỹ năng, tỉnh / thành.
 * Danh mục đang được dùng không xoá được — ngành nghề thì có thể ẩn (isActive = false).
 */

export const LABELS = { industries: 'ngành nghề', skills: 'kỹ năng', locations: 'tỉnh/thành' };

const slugify = (name) => removeDiacritics(name).replace(/\s+/g, '-').slice(0, 120);
const clean = (value) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');

const assertType = (type) => {
  if (!CATEGORY_TYPES.includes(type)) throw new ApiError(404, 'NOT_FOUND', 'Loại danh mục không tồn tại');
};

const load = async (type, id) => {
  const item = await categoryRepository.findById(type, Number(id));
  if (!item) throw new ApiError(404, 'NOT_FOUND', `Không tìm thấy ${LABELS[type]}`);
  return item;
};

const duplicateError = (type) =>
  new ApiError(409, 'DUPLICATE_NAME', `Đã có ${LABELS[type]} trùng tên`, {}, { name: `Đã có ${LABELS[type]} trùng tên` });

/** Dữ liệu ghi theo từng loại */
const toData = (type, body, { creating }) => {
  const name = clean(body.name);
  if (type === 'industries') {
    return {
      name,
      slug: slugify(name),
      ...(body.description !== undefined && { description: clean(body.description) || null }),
      ...(typeof body.isActive === 'boolean' && { isActive: body.isActive }),
    };
  }
  if (type === 'skills') return { name, slug: slugify(name) };
  return { name, ...(creating && { code: slugify(name), level: 'PROVINCE' }) };
};

/** GET /admin/categories/:type?q= */
export const list = async (type, query) => {
  assertType(type);
  return categoryRepository.list(type, searchText(query.q));
};

/** POST /admin/categories/:type */
export const create = async (type, body) => {
  assertType(type);
  const data = toData(type, body, { creating: true });
  if (await categoryRepository.findByName(type, data.name)) throw duplicateError(type);
  try {
    const created = await categoryRepository.create(type, data);
    return load(type, created.id);
  } catch (error) {
    if (error.code === 'P2002') throw duplicateError(type);
    throw error;
  }
};

/** PUT /admin/categories/:type/:id — đổi tên / mô tả / ẩn hiện ngành nghề */
export const update = async (type, id, body) => {
  assertType(type);
  const before = await load(type, id);
  const data = toData(type, body, { creating: false });
  const sameName = await categoryRepository.findByName(type, data.name);
  if (sameName && sameName.id !== before.id) throw duplicateError(type);
  try {
    await categoryRepository.update(type, before.id, data);
  } catch (error) {
    if (error.code === 'P2002') throw duplicateError(type);
    throw error;
  }
  return { item: await load(type, before.id), before };
};

/** DELETE /admin/categories/:type/:id — chỉ khi chưa được dùng ở đâu */
export const remove = async (type, id) => {
  assertType(type);
  const item = await load(type, id);
  if (item.usage > 0) {
    const hint = type === 'industries' ? ' Hãy chuyển sang "Ngừng dùng" thay vì xoá.' : '';
    throw new ApiError(409, 'IN_USE', `${LABELS[type][0].toUpperCase()}${LABELS[type].slice(1)} đang được dùng ở ${item.usage} nơi nên không xoá được.${hint}`);
  }
  await categoryRepository.remove(type, item.id);
  return item;
};
