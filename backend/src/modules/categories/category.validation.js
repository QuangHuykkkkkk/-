/**
 * Kiểm tra dữ liệu danh mục: ngành nghề, kỹ năng, tỉnh / thành.
 */

export const CATEGORY_TYPES = ['industries', 'skills', 'locations'];

const str = (value) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');

export const categoryValidation = (body) => {
  const errors = {};
  const name = str(body.name);
  if (name.length < 2) errors.name = 'Tên cần ít nhất 2 ký tự';
  else if (name.length > 100) errors.name = 'Tên tối đa 100 ký tự';
  if (body.description !== undefined && str(body.description).length > 500) errors.description = 'Mô tả tối đa 500 ký tự';
  if (body.isActive !== undefined && typeof body.isActive !== 'boolean') errors.isActive = 'isActive phải là true/false';
  return errors;
};
