import client from './client';

/**
 * Các hàm gọi API xác thực.
 * Hỗ trợ cả response dạng thô ({ accessToken, user }) và dạng bọc ({ success, data: {...} }).
 */
const unwrap = (response) => response.data?.data ?? response.data;

/** @param {{ email: string, password: string, role: 'student'|'employer' }} payload */
export const register = (payload) => client.post('/auth/register', payload).then(unwrap);

/** @returns {Promise<{ accessToken: string, user: object }>} */
export const verifyEmail = ({ email, otp }) => client.post('/auth/verify-email', { email, otp }).then(unwrap);

export const resendOtp = ({ email }) => client.post('/auth/resend-otp', { email }).then(unwrap);

/** @returns {Promise<{ accessToken: string, user: object }>} */
export const login = ({ email, password, remember }) =>
  client.post('/auth/login', { email, password, remember }).then(unwrap);

export const logout = () => client.post('/auth/logout').then(unwrap);

/** @returns {Promise<object>} user */
export const getMe = () =>
  client.get('/auth/me').then(unwrap).then((body) => body.user ?? body);

export const forgotPassword = ({ email }) => client.post('/auth/forgot-password', { email }).then(unwrap);

export const resetPassword = ({ token, password }) =>
  client.post('/auth/reset-password', { token, password }).then(unwrap);
