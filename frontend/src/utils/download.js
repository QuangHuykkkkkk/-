import client from '../api/client';
import { vnDateKey } from './format';

/** Lưu Blob thành tệp trên máy */
export const saveBlob = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const parseBlobError = async (blob) => {
  try {
    return JSON.parse(await blob.text());
  } catch {
    return {};
  }
};

/**
 * Tải CSV từ API (cần access token nên không dùng link thường).
 * Lỗi trả về dạng Blob → đọc lại JSON để lấy code / message.
 */
export const downloadCsv = async (url, params, name) => {
  let response;
  try {
    response = await client.get(url, { params, responseType: 'blob', timeout: 60_000 });
  } catch (error) {
    if (!(error?.data instanceof Blob)) throw error;
    const body = await parseBlobError(error.data);
    throw { ...error, code: body.code ?? error.code, message: body.message ?? error.message, data: body };
  }
  saveBlob(response.data, `${name}-${vnDateKey(new Date())}.csv`);
};
