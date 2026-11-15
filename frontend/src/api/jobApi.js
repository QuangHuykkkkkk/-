import client from './client';

/**
 * API tin tuyển dụng: công khai (/jobs), nhà tuyển dụng (/employers/me/jobs), admin (/admin/jobs).
 */
const unwrap = (response) => response.data?.data ?? response.data;
/** Trả cả message của server (ví dụ "Tin đã được đăng" / "Tin đang chờ kiểm duyệt") */
const withMessage = (response) => ({ job: response.data?.data, message: response.data?.message });

// ----- Công khai -----
let metaCache = null;
/** Danh mục ít thay đổi → lưu đệm trong phiên làm việc */
export const getMeta = () => {
  if (!metaCache) {
    metaCache = client
      .get('/jobs/meta')
      .then(unwrap)
      .catch((error) => {
        metaCache = null;
        throw error;
      });
  }
  return metaCache;
};
export const searchJobs = (params) => client.get('/jobs', { params }).then(unwrap);
export const getJob = (slugId) => client.get(`/jobs/${slugId}`).then(unwrap);

// ----- Nhà tuyển dụng -----
export const listMyJobs = (status) => client.get('/employers/me/jobs', { params: status ? { status } : {} }).then(unwrap);
export const getMyJob = (id) => client.get(`/employers/me/jobs/${id}`).then(unwrap);
export const checkJob = (payload) => client.post('/employers/me/jobs/check', payload).then(unwrap);
export const createJob = (payload) => client.post('/employers/me/jobs', payload).then(withMessage);
export const updateJob = (id, payload) => client.put(`/employers/me/jobs/${id}`, payload).then(withMessage);
export const submitJob = (id) => client.post(`/employers/me/jobs/${id}/submit`).then(withMessage);
/** @param {'pause'|'resume'|'close'|'duplicate'} action */
export const jobAction = (id, action) => client.post(`/employers/me/jobs/${id}/${action}`).then(unwrap);
export const deleteJob = (id) => client.delete(`/employers/me/jobs/${id}`);

// ----- Quản trị viên -----
export const adminListJobs = (params) => client.get('/admin/jobs', { params }).then(unwrap);
export const adminGetJob = (id) => client.get(`/admin/jobs/${id}`).then(unwrap);
/** @param {'approve'|'reject'|'hide'|'restore'} action */
export const adminJobAction = (id, action, reason) =>
  client.post(`/admin/jobs/${id}/${action}`, reason ? { reason } : undefined).then(unwrap);
