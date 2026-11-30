import client from './client';
import unwrap from './unwrap';

/** API tài khoản của tôi (Đợt 5 — Bước 5). */

/** → { revokedSessions } | 400 WRONG_PASSWORD { fields.currentPassword } */
export const changePassword = (payload) => client.post('/me/password', payload).then(unwrap);

export const getContact = () => client.get('/me/contact').then(unwrap);
/** payload: { contactEmail, phone, version } → 409 VERSION_CONFLICT */
export const updateContact = (payload) => client.patch('/me/contact', payload).then(unwrap);

export const getSessions = () => client.get('/me/sessions').then(unwrap);
export const revokeSession = (id) => client.delete(`/me/sessions/${id}`).then(unwrap);
export const revokeOtherSessions = () => client.post('/me/sessions/revoke-others').then(unwrap);

/** → { contactSharePolicy, isDiscoverable, changeNotice } */
export const getPrivacy = () => client.get('/student/privacy').then(unwrap);
/** payload: { contactSharePolicy?, isDiscoverable? } */
export const savePrivacy = (payload) => client.patch('/student/privacy', payload).then(unwrap);
export const listProfileViews = (params) => client.get('/student/profile-views', { params }).then(unwrap);
