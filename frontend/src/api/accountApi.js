import client from './client';

/** Tài khoản của tôi (mọi vai trò) — đặt dưới /auth để cookie phiên được gửi kèm */
const unwrap = (response) => response.data?.data ?? response.data;

export const getAccount = () => client.get('/auth/account').then(unwrap);
export const updateAccount = (body) => client.put('/auth/account', body).then(unwrap);
export const changePassword = (body) => client.post('/auth/account/change-password', body).then(unwrap);
export const logoutOthers = () => client.post('/auth/account/logout-others').then(unwrap);
