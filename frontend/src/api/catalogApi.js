import client from './client';

/**
 * API danh mục.
 * type: 'industries' | 'skills' | 'job-types' | 'verification-document-types' | 'report-reasons' | 'locations'
 */
const unwrap = (response) => response.data?.data ?? response.data;

// ----- Quản trị (/admin/catalog) -----

/** @returns {Promise<{ items: object[], total: number }>} */
export const listCatalog = (type, params = {}) => client.get(`/admin/catalog/${type}`, { params }).then(unwrap);

export const createCatalogItem = (type, payload) => client.post(`/admin/catalog/${type}`, payload).then(unwrap);

/** payload phải kèm version để phát hiện sửa đồng thời (409 VERSION_CONFLICT) */
export const updateCatalogItem = (type, id, payload) =>
  client.patch(`/admin/catalog/${type}/${id}`, payload).then(unwrap);

/** @returns {Promise<{ duplicate: boolean, match?: { id: number, name: string } }>} */
export const checkCatalogName = (type, { name, excludeId, parentId }) =>
  client.get(`/admin/catalog/${type}/check-name`, { params: { name, excludeId, parentId } }).then(unwrap);

/**
 * Nhập khu vực từ CSV (multipart).
 * @param {File} file
 * @param {(event: { loaded: number, total?: number }) => void} [onUploadProgress]
 * @returns {Promise<{ valid: number, invalid: number, errors: { line: number, code?: string, message: string }[] }>}
 */
export const importLocations = (file, onUploadProgress) => {
  const form = new FormData();
  form.append('file', file);
  return client.post('/admin/catalog/locations/import', form, { onUploadProgress }).then(unwrap);
};

// ----- Công khai (/catalog) — dùng cho các form -----

/** @returns {Promise<object[]>} chỉ các mục đang dùng */
export const getPublicCatalog = (type, params = {}) =>
  client
    .get(`/catalog/${type}`, { params: { active: true, ...params } })
    .then(unwrap)
    .then((body) => body.items ?? body);
