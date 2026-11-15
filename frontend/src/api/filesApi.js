import client from './client';
import unwrap from './unwrap';

/**
 * Tải tệp lên (multipart). Tiến trình báo qua onProgress (0–100).
 * @param {File} file
 * @param {'logo'|'verification_document'} purpose
 * @param {(percent: number) => void} [onProgress]
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ id: number, url: string|null, originalName: string, mimeType: string, sizeBytes: number }>}
 */
export const uploadFile = (file, purpose, onProgress, signal) => {
  const form = new FormData();
  form.append('file', file);
  form.append('purpose', purpose);
  return client
    .post('/files', form, {
      signal,
      onUploadProgress: (event) => onProgress?.(Math.round(((event.loaded ?? 0) / (event.total || file.size || 1)) * 100)),
    })
    .then(unwrap);
};

/** Link xem tài liệu riêng tư (có hạn, mỗi lượt xem được ghi nhật ký). */
export const getFileViewUrl = (id) => client.get(`/files/${id}/view-url`).then(unwrap);
