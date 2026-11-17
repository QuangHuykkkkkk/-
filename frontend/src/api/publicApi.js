import client from './client';
import { countFilterName } from '../utils/jobSearch';
import unwrap from './unwrap';

/** API công khai (không cần đăng nhập) — Đợt 1 Bước 4 */

export const searchJobs = (params) => client.get('/jobs', { params }).then(unwrap);

/** Số việc khi bỏ một nhóm lọc (gợi ý khi không có kết quả) */
export const countJobsWithout = (group, params) =>
  client.get('/jobs/count-without', { params: { ...params, filter: countFilterName(group) } }).then(unwrap);

export const getPublicJob = (id) => client.get(`/jobs/${id}`).then(unwrap);

export const getSimilarJobs = (id, limit = 4) => client.get(`/jobs/${id}/similar`, { params: { limit } }).then(unwrap);

export const getPublicEmployer = (slug) => client.get(`/employers/${slug}`).then(unwrap);

export const getEmployerPublicJobs = (slug, params) => client.get(`/employers/${slug}/jobs`, { params }).then(unwrap);

export const getHome = () => client.get('/home').then(unwrap);
