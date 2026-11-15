import client from './client';

/**
 * API hồ sơ đơn vị + xác minh của nhà tuyển dụng (/employers/me/...).
 */
const unwrap = (response) => response.data?.data ?? response.data;

/** @returns {Promise<{ profile: object|null }>} */
export const getProfile = () => client.get('/employers/me/profile').then(unwrap);

/** @returns {Promise<{ profile: object, verificationReset: boolean }>} */
export const updateProfile = (payload) => client.put('/employers/me/profile', payload).then(unwrap);

export const getVerification = () => client.get('/employers/me/verification').then(unwrap);

/** @returns {Promise<{ token: string, steps: ('front'|'left'|'right')[], expiresAt: string }>} */
export const startLiveness = () => client.post('/employers/me/verification/liveness').then(unwrap);

/**
 * Kiểm tra nhanh một ảnh (không lưu).
 * @param {'businessLicense'|'idFront'|'idBack'|'workplacePhoto'} kind
 * @param {File} file
 * @returns {Promise<{ ok: boolean, issues: string[], warnings: string[], extracted: object }>}
 */
export const checkImage = (kind, file) => {
  const form = new FormData();
  form.append('kind', kind);
  form.append('file', file);
  return client.post('/employers/me/verification/check-image', form, { timeout: 60000 }).then(unwrap);
};

/**
 * Xác thực khuôn mặt ngay sau khi quét: người thật + khớp ảnh CCCD mặt trước.
 * @param {{ token: string, idFront: File, blobs: Blob[] }} args
 * @returns {Promise<{ status: 'match'|'review', similarity: number, expiresAt: string }>}
 */
export const faceCheck = ({ token, idFront, blobs }) => {
  const form = new FormData();
  form.append('livenessToken', token);
  form.append('idFront', idFront);
  blobs.forEach((blob, i) => form.append('selfies', blob, `selfie-${i + 1}.jpg`));
  return client.post('/employers/me/verification/face-check', form, { timeout: 90000 }).then(unwrap);
};

/**
 * Gửi hồ sơ xác minh. Server chạy kiểm tra tự động (OCR, tra cứu thuế, khuôn mặt) nên có thể mất tới ~1 phút.
 * @param {FormData} form
 * @param {(percent: number) => void} [onProgress]
 */
export const submitVerification = (form, onProgress) =>
  client
    .post('/employers/me/verification', form, {
      timeout: 120000,
      onUploadProgress: (event) => {
        if (onProgress && event.total) onProgress(Math.round((event.loaded / event.total) * 100));
      },
    })
    .then(unwrap);
