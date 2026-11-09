/**
 * Lỗi theo từng ô từ server: { code, fields: { tenTruong: 'thông báo' } }
 * (chấp nhận cả `errors` — định dạng của backend xác thực).
 * @param {{ data?: object }} error lỗi đã chuẩn hoá bởi api/client.js
 * @returns {Record<string, string>}
 */
export const getFieldErrors = (error) => error?.data?.fields ?? error?.data?.errors ?? {};

export const isVersionConflict = (error) => error?.status === 409 && error?.code === 'VERSION_CONFLICT';
