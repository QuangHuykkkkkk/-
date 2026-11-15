import client from './client';
import unwrap from './unwrap';

// ----- Hồ sơ đơn vị -----

/** @returns {Promise<object>} profile (kèm verificationStatus, verifiedAt, verifiedInfo) */
export const getEmployerProfile = () => client.get('/employer/profile').then(unwrap);

/** payload kèm version — 409 VERSION_CONFLICT nếu người khác vừa lưu, 422 {fields} nếu dữ liệu sai */
export const updateEmployerProfile = (payload) => client.put('/employer/profile', payload).then(unwrap);

/** Số liệu cho trang Tổng quan */
export const getEmployerOverview = () => client.get('/employer/overview').then(unwrap);

// ----- Xác minh -----

/** @returns {Promise<{ status, current, history, draft, requirements, config, verifiedAt, verifiedInfo }>} */
export const getVerification = () => client.get('/employer/verification').then(unwrap);

export const saveVerificationDraft = (step, data) => client.put('/employer/verification/draft', { step, data }).then(unwrap);

/** 422 { fields, missingDocuments } nếu chưa đầy đủ */
export const submitVerification = (data) => client.post('/employer/verification/submit', { data }).then(unwrap);
