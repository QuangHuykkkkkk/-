import client from './client';

/**
 * API tuyển dụng: ứng tuyển, ứng viên, lịch phỏng vấn, đề nghị nhận việc, tổng quan nhà tuyển dụng.
 */
const unwrap = (response) => response.data?.data ?? response.data;

// ----- Sinh viên -----
export const applyJob = (jobId, payload) => client.post(`/jobs/${jobId}/apply`, payload).then(unwrap);
export const myApplications = () => client.get('/applications/mine').then(unwrap);
export const withdrawApplication = (id, reason) => client.post(`/applications/${id}/withdraw`, { reason }).then(unwrap);
export const confirmInterview = (id) => client.post(`/interviews/${id}/confirm`).then(unwrap);
export const requestReschedule = (id, payload) => client.post(`/interviews/${id}/reschedule-request`, payload).then(unwrap);
export const acceptOffer = (id, note) => client.post(`/offers/${id}/accept`, { note }).then(unwrap);
export const declineOffer = (id, note) => client.post(`/offers/${id}/decline`, { note }).then(unwrap);

// ----- Nhà tuyển dụng: tổng quan -----
export const employerPending = () => client.get('/employers/me/dashboard/pending').then(unwrap);
export const employerOverview = () => client.get('/employers/me/dashboard/overview').then(unwrap);
export const employerStats = (days = 30) => client.get('/employers/me/dashboard/stats', { params: { days } }).then(unwrap);

// ----- Nhà tuyển dụng: ứng viên -----
export const listCandidates = (params) => client.get('/employers/me/applications', { params }).then(unwrap);
export const getCandidate = (id) => client.get(`/employers/me/applications/${id}`).then(unwrap);
/** @param {'reviewing'|'shortlisted'|'rejected'} status */
export const setCandidateStatus = (id, status, note) =>
  client.post(`/employers/me/applications/${id}/status`, { status, ...(note && { note }) }).then(unwrap);

// ----- Nhà tuyển dụng: phỏng vấn -----
export const listInterviews = (scope) => client.get('/employers/me/interviews', { params: { scope } }).then(unwrap);
export const createInterview = (applicationId, payload) =>
  client.post(`/employers/me/applications/${applicationId}/interviews`, payload).then(unwrap);
export const updateInterview = (id, payload) => client.put(`/employers/me/interviews/${id}`, payload).then(unwrap);
export const cancelInterview = (id, reason) => client.post(`/employers/me/interviews/${id}/cancel`, { reason }).then(unwrap);
export const completeInterview = (id) => client.post(`/employers/me/interviews/${id}/complete`).then(unwrap);
export const respondReschedule = (id, accept, note) =>
  client.post(`/employers/me/interviews/${id}/reschedule-response`, { accept, ...(note && { note }) }).then(unwrap);

// ----- Nhà tuyển dụng: đề nghị -----
export const listOffers = (status) => client.get('/employers/me/offers', { params: status ? { status } : {} }).then(unwrap);
export const createOffer = (applicationId, payload) => client.post(`/employers/me/applications/${applicationId}/offers`, payload).then(unwrap);
export const withdrawOffer = (id, reason) => client.post(`/employers/me/offers/${id}/withdraw`, { reason }).then(unwrap);
