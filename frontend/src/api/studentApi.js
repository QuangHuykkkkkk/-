import client from './client';
import unwrap from './unwrap';

/**
 * API khu sinh viên (Đợt 2): hồ sơ, CV, lịch rảnh, việc đã lưu.
 * Mọi API sửa hồ sơ trả về TOÀN BỘ hồ sơ như GET /student/profile (kèm completeness, version mới).
 */

export const getStudentProfile = () => client.get('/student/profile').then(unwrap);
export const updateBasic = (payload) => client.patch('/student/profile/basic', payload).then(unwrap);
export const updateEducation = (payload) => client.patch('/student/profile/education', payload).then(unwrap);
export const updateBio = (payload) => client.patch('/student/profile/bio', payload).then(unwrap);
/** @param {{ skillId: number, level: number|null }[]} skills */
export const replaceSkills = (skills) => client.put('/student/profile/skills', { skills }).then(unwrap);

export const createExperience = (payload) => client.post('/student/experiences', payload).then(unwrap);
export const updateExperience = (id, payload) => client.put(`/student/experiences/${id}`, payload).then(unwrap);
export const deleteExperience = (id) => client.delete(`/student/experiences/${id}`).then(unwrap);

/** → 201 hồ sơ | 422 MAX_CVS */
export const createCv = (fileId, title) => client.post('/student/cvs', { fileId, title }).then(unwrap);
export const updateCv = (id, payload) => client.patch(`/student/cvs/${id}`, payload).then(unwrap);
export const archiveCv = (id) => client.post(`/student/cvs/${id}/archive`).then(unwrap);
export const restoreCv = (id) => client.post(`/student/cvs/${id}/restore`).then(unwrap);

/** @param {{ locationIds: number[], industryIds: number[] }} payload */
export const updatePreferences = (payload) => client.put('/student/preferences', payload).then(unwrap);
/** @param {'on_apply'|'on_interview'} contactSharePolicy */
export const updatePrivacy = (contactSharePolicy) => client.patch('/student/privacy', { contactSharePolicy }).then(unwrap);

export const getAvailability = () => client.get('/student/availability').then(unwrap);
/** → lịch đã lưu | 422 OVERLAP { slots } */
export const replaceAvailability = (slots) => client.put('/student/availability', { slots }).then(unwrap);

/** Số liệu cho menu: { unseenApplications, needsActionApplications, activeApplications, savedJobs, completenessPct } */
export const getStudentOverview = () => client.get('/student/overview').then(unwrap);

/** Gợi ý ô Trường → [{ name }] */
export const searchSchools = (q) => client.get('/catalog/schools', { params: { q } }).then(unwrap);

// ---------------- Việc đã lưu ----------------
export const getSavedJobIds = () => client.get('/student/saved-jobs/ids').then(unwrap);
export const listSavedJobs = (params) => client.get('/student/saved-jobs', { params }).then(unwrap);
export const saveJob = (jobId) => client.put(`/student/saved-jobs/${jobId}`).then(unwrap);
export const unsaveJob = (jobId) => client.delete(`/student/saved-jobs/${jobId}`).then(unwrap);
/** @param {{ jobIds?: number[], filter?: 'closed' }} payload → { removed } */
export const bulkUnsaveJobs = (payload) => client.post('/student/saved-jobs/bulk-delete', payload).then(unwrap);
