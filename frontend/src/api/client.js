import axios from 'axios';
import { API_URL } from '../config';
import vi from '../i18n/vi';
import unwrap from './unwrap';

/**
 * Axios instance dùng chung.
 * - Access token chỉ giữ trong bộ nhớ (biến module), KHÔNG lưu localStorage.
 * - Refresh token do backend đặt trong cookie httpOnly (withCredentials).
 */
const client = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 15000,
});

let accessToken = null;

/** Số lần đã gọi /auth/refresh (trang /kitchen-sink dùng để kiểm tra "nhiều 401 chỉ refresh một lần") */
export const sessionStats = { refreshCalls: 0 };
let sessionExpiredHandler = null;
let refreshPromise = null;

export const setAccessToken = (token) => {
  accessToken = token || null;
};

export const getAccessToken = () => accessToken;

/** AuthContext đăng ký hàm xoá phiên khi refresh thất bại. */
export const setSessionExpiredHandler = (handler) => {
  sessionExpiredHandler = handler;
};

let accountLockedHandler = null;

/** AuthContext đăng ký hàm xử lý khi tài khoản bị khoá trong lúc đang dùng (403 ACCOUNT_LOCKED). */
export const setAccountLockedHandler = (handler) => {
  accountLockedHandler = handler;
};

/** Các request không cần (hoặc không được) tự refresh khi gặp 401 */
const SKIP_REFRESH = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/verify-email',
  '/auth/resend-otp',
  '/auth/forgot-password',
  '/auth/reset-password',
];

/**
 * Chuẩn hoá lỗi Axios thành { status, code, message, data } để mọi trang hiển thị thống nhất.
 * status = 0 nghĩa là lỗi mạng / không kết nối được máy chủ.
 */
export const normalizeError = (error) => {
  if (error?.isApiError) return error;
  const response = error?.response;
  if (!response) {
    return { isApiError: true, status: 0, code: 'NETWORK_ERROR', message: vi.errors.network, data: null };
  }
  const body = response.data && typeof response.data === 'object' ? response.data : {};
  return {
    isApiError: true,
    status: response.status,
    code: body.code ?? `HTTP_${response.status}`,
    message: body.message ?? vi.errors.generic,
    data: body,
  };
};

const refreshAccessToken = async () => {
  sessionStats.refreshCalls += 1;
  const response = await client.post('/auth/refresh');
  const body = unwrap(response);
  setAccessToken(body.accessToken);
  return body.accessToken;
};

client.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const shouldRefresh =
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !SKIP_REFRESH.some((path) => original.url?.startsWith(path));

    if (!shouldRefresh) {
      const normalized = normalizeError(error);
      if (normalized.code === 'ACCOUNT_LOCKED') accountLockedHandler?.(normalized.data?.lockReason ?? null);
      return Promise.reject(normalized);
    }

    original._retry = true;
    try {
      // Nhiều request cùng gặp 401 → dùng chung MỘT lần gọi /auth/refresh
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }
      const token = await refreshPromise;
      original.headers.Authorization = `Bearer ${token}`;
      return client(original);
    } catch (refreshError) {
      // Tài khoản bị khoá: accountLockedHandler đã xử lý ở request refresh, giữ lại lý do để hiển thị
      if (refreshError?.code === 'ACCOUNT_LOCKED') return Promise.reject(refreshError);
      setAccessToken(null);
      sessionExpiredHandler?.();
      return Promise.reject(normalizeError(refreshError));
    }
  },
);

export default client;
