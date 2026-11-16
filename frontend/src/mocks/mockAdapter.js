import { AxiosError } from 'axios';
import { OTP_CONFIG } from '../config';
import { catalogRoutes } from './catalogMock';
import { filesRoutes } from './filesMock';
import { publicRoutes } from './publicMock';
import { jobsRoutes } from './jobsMock';
import { markCurrentEmployerVerified, verificationRoutes } from './verificationMock';

/** Các API giả lập dạng mẫu đường dẫn (Đợt 1) — thứ tự quan trọng */
const PATTERN_ROUTES = [...catalogRoutes, ...filesRoutes, ...verificationRoutes, ...jobsRoutes, ...publicRoutes];

// Công cụ thử trong console (chỉ môi trường dev): window.__mock.verifyEmployer()
if (import.meta.env.DEV && typeof window !== 'undefined') {
  window.__mock = { verifyEmployer: markCurrentEmployerVerified };
}

/**
 * Giả lập API xác thực khi VITE_USE_MOCK=true (gán vào client.defaults.adapter).
 *
 * Tài khoản mẫu (mật khẩu chung: Demo1234, OTP đúng: 123456):
 *   sv@demo.vn     sinh viên, hoạt động
 *   ntd@demo.vn    nhà tuyển dụng, hoạt động
 *   admin@demo.vn  admin
 *   khoa@demo.vn   bị khoá
 *   moi@demo.vn    chưa xác thực email
 *
 * Kịch bản kiểm thử thêm:
 *   - OTP "000000"                      → 410 OTP_EXPIRED
 *   - Email chứa "loi-mang"             → lỗi mạng (không có response)
 *   - Đặt lại mật khẩu với token "het-han" → 410 TOKEN_EXPIRED
 *
 * "Cookie" refresh token được mô phỏng bằng sessionStorage/localStorage (chỉ trong chế độ mock).
 */

const PASSWORD = 'Demo1234';
const VALID_OTP = '123456';
const EXPIRED_OTP = '000000';
const LOCKOUT_SECONDS = 15 * 60;
const SESSION_KEY = 'mock.refreshSession';

const users = [
  {
    id: 1,
    email: 'sv@demo.vn',
    role: 'student',
    status: 'active',
    emailVerifiedAt: '2026-09-01T08:00:00.000Z',
    lockReason: null,
    displayName: 'Nguyễn Minh Anh',
    unreadNotifications: 3,
  },
  {
    id: 2,
    email: 'ntd@demo.vn',
    role: 'employer',
    status: 'active',
    emailVerifiedAt: '2026-08-15T08:00:00.000Z',
    lockReason: null,
    displayName: 'Cà Phê Sáng',
    unreadNotifications: 5,
  },
  {
    id: 3,
    email: 'admin@demo.vn',
    role: 'admin',
    status: 'active',
    emailVerifiedAt: '2026-01-01T08:00:00.000Z',
    lockReason: null,
    displayName: 'Quản trị viên',
    unreadNotifications: 0,
  },
  {
    id: 4,
    email: 'khoa@demo.vn',
    role: 'student',
    status: 'locked',
    emailVerifiedAt: '2026-05-10T08:00:00.000Z',
    lockReason: 'Tài khoản gửi nhiều đơn ứng tuyển rác trong thời gian ngắn, vi phạm điều khoản sử dụng.',
    displayName: 'Lê Văn Khoa',
    unreadNotifications: 0,
  },
  {
    id: 5,
    email: 'moi@demo.vn',
    role: 'student',
    status: 'unverified',
    emailVerifiedAt: null,
    lockReason: null,
    displayName: 'Phạm Thu Mới',
    unreadNotifications: 0,
  },
];

const passwords = new Map(users.map((u) => [u.email, PASSWORD]));
/** email → { expiresAt, attempts, lastSentAt, lockedUntil } */
const otpStates = new Map();
/** accessToken → userId */
const accessTokens = new Map();

/** Số lần /auth/refresh được gọi — dùng để kiểm thử "chỉ refresh một lần". */
export const mockStats = { refreshCalls: 0 };

const now = () => Date.now();
const delay = () => new Promise((resolve) => setTimeout(resolve, 400 + Math.random() * 400));
const publicUser = (user) => ({ ...user });
const findUser = (email = '') => users.find((u) => u.email === String(email).trim().toLowerCase());

const issueOtp = (email) => {
  otpStates.set(email, {
    expiresAt: now() + OTP_CONFIG.ttlMinutes * 60 * 1000,
    attempts: 0,
    lastSentAt: now(),
    lockedUntil: 0,
  });
};

// Tài khoản chưa xác thực có sẵn mã OTP
issueOtp('moi@demo.vn');

const issueAccessToken = (user) => {
  const token = `mock-access-${user.id}-${Math.random().toString(36).slice(2)}`;
  accessTokens.set(token, user.id);
  return token;
};

const storage = (remember) => (remember ? window.localStorage : window.sessionStorage);

const saveSession = (userId, remember) => {
  try {
    clearSession();
    storage(remember).setItem(SESSION_KEY, String(userId));
  } catch {
    /* bỏ qua: trình duyệt chặn storage */
  }
};

const readSession = () => {
  try {
    return window.sessionStorage.getItem(SESSION_KEY) ?? window.localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
};

const clearSession = () => {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* bỏ qua */
  }
};

/** Dùng trên trang kitchen-sink: làm access token hiện tại mất hiệu lực. */
export const invalidateMockAccessTokens = () => accessTokens.clear();

// ------------------------------------------------------------------

const respond = (config, status, data = null) => {
  const response = { data, status, statusText: String(status), headers: {}, config, request: {} };
  if (status >= 400) {
    throw new AxiosError(
      data?.message ?? `Request failed with status code ${status}`,
      status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
      config,
      {},
      response,
    );
  }
  return response;
};

const error = (config, status, code, message, extra = {}) =>
  respond(config, status, { success: false, code, message, ...extra });

const networkError = (config) => {
  throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config, {});
};

const parseBody = (config) => {
  if (!config.data) return {};
  if (typeof config.data === 'string') {
    try {
      return JSON.parse(config.data);
    } catch {
      return {};
    }
  }
  return config.data;
};

const getAuthUser = (config) => {
  const header = config.headers?.Authorization ?? config.headers?.authorization ?? '';
  const token = String(header).replace(/^Bearer\s+/i, '');
  const userId = accessTokens.get(token);
  return users.find((u) => u.id === userId) ?? null;
};

const handlers = {
  'POST /auth/register': (config, body) => {
    const email = String(body.email ?? '').trim().toLowerCase();
    if (findUser(email)) {
      return error(config, 409, 'EMAIL_TAKEN', 'Email này đã được đăng ký.');
    }
    const user = {
      id: users.length + 1,
      email,
      role: body.role === 'employer' ? 'employer' : 'student',
      status: 'unverified',
      emailVerifiedAt: null,
      lockReason: null,
      displayName: email.split('@')[0],
      unreadNotifications: 0,
    };
    users.push(user);
    passwords.set(email, body.password);
    issueOtp(email);
    return respond(config, 201, { userId: user.id });
  },

  'POST /auth/verify-email': (config, body) => {
    const user = findUser(body.email);
    const state = user && otpStates.get(user.email);
    if (!user || !state) {
      return error(config, 400, 'OTP_INVALID', 'Mã không đúng.', { attemptsLeft: OTP_CONFIG.maxAttempts });
    }
    if (state.lockedUntil > now()) {
      return error(config, 429, 'TOO_MANY_ATTEMPTS', 'Nhập sai quá nhiều lần.', {
        retryAfterSeconds: Math.ceil((state.lockedUntil - now()) / 1000),
      });
    }
    if (body.otp === EXPIRED_OTP || state.expiresAt < now()) {
      return error(config, 410, 'OTP_EXPIRED', 'Mã đã hết hạn.');
    }
    if (body.otp !== VALID_OTP) {
      state.attempts += 1;
      const attemptsLeft = OTP_CONFIG.maxAttempts - state.attempts;
      if (attemptsLeft <= 0) {
        state.lockedUntil = now() + LOCKOUT_SECONDS * 1000;
        return error(config, 429, 'TOO_MANY_ATTEMPTS', 'Nhập sai quá nhiều lần.', {
          retryAfterSeconds: LOCKOUT_SECONDS,
        });
      }
      return error(config, 400, 'OTP_INVALID', 'Mã không đúng.', { attemptsLeft });
    }

    otpStates.delete(user.email);
    user.status = 'active';
    user.emailVerifiedAt = new Date().toISOString();
    saveSession(user.id, false);
    return respond(config, 200, { accessToken: issueAccessToken(user), user: publicUser(user) });
  },

  'POST /auth/resend-otp': (config, body) => {
    const user = findUser(body.email);
    const state = user && otpStates.get(user.email);
    const cooldownMs = OTP_CONFIG.resendCooldownSeconds * 1000;
    if (state && now() - state.lastSentAt < cooldownMs) {
      return error(config, 429, 'RESEND_TOO_SOON', 'Vui lòng chờ trước khi gửi lại mã.', {
        retryAfterSeconds: Math.ceil((cooldownMs - (now() - state.lastSentAt)) / 1000),
      });
    }
    if (user && user.status === 'unverified') issueOtp(user.email);
    return respond(config, 204);
  },

  'POST /auth/login': (config, body) => {
    const user = findUser(body.email);
    if (!user || passwords.get(user.email) !== body.password) {
      return error(config, 401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.');
    }
    if (user.status === 'locked') {
      return error(config, 403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khoá.', { lockReason: user.lockReason });
    }
    if (user.status === 'unverified') {
      return error(config, 403, 'EMAIL_UNVERIFIED', 'Email chưa được xác thực.');
    }
    saveSession(user.id, Boolean(body.remember));
    return respond(config, 200, { accessToken: issueAccessToken(user), user: publicUser(user) });
  },

  'POST /auth/refresh': (config) => {
    mockStats.refreshCalls += 1;
    const userId = Number(readSession());
    const user = users.find((u) => u.id === userId);
    if (!user || user.status === 'locked') {
      return error(config, 401, 'REFRESH_INVALID', 'Phiên đăng nhập đã hết hạn.');
    }
    return respond(config, 200, { accessToken: issueAccessToken(user) });
  },

  'POST /auth/logout': (config) => {
    clearSession();
    return respond(config, 204);
  },

  'GET /auth/me': (config) => {
    const user = getAuthUser(config);
    if (!user) return error(config, 401, 'UNAUTHORIZED', 'Chưa đăng nhập.');
    return respond(config, 200, { user: publicUser(user) });
  },

  // Luôn 204: không tiết lộ email có tồn tại hay không
  'POST /auth/forgot-password': (config) => respond(config, 204),

  'POST /auth/reset-password': (config, body) => {
    if (!body.token || body.token === 'het-han') {
      return error(config, 410, 'TOKEN_EXPIRED', 'Liên kết đã hết hạn.');
    }
    return respond(config, 204);
  },
};

/** Adapter Axios: (config) => Promise<response> */
export const mockAdapter = async (config) => {
  await delay();
  const path = (config.url ?? '').split('?')[0];
  const key = `${(config.method ?? 'get').toUpperCase()} ${path}`;
  const body = parseBody(config);

  if (String(body.email ?? '').includes('loi-mang')) return networkError(config);

  const handler = handlers[key];
  if (handler) return handler(config, body);

  // Các API Đợt 1 (danh mục…): khớp mẫu đường dẫn có tham số
  const route = matchRoute(config.method, path);
  if (route) {
    const query = { ...Object.fromEntries(new URLSearchParams((config.url ?? '').split('?')[1] ?? '')), ...config.params };
    const result = await route.handler({ params: route.params, query, body, config });
    return respond(config, result.status, result.data);
  }

  return error(config, 404, 'NOT_FOUND', `Mock chưa hỗ trợ ${key}`);
};

/** Tìm route trong PATTERN_ROUTES khớp method + path, trả { handler, params } */
const matchRoute = (method = 'get', path) => {
  for (const route of PATTERN_ROUTES) {
    if (route.method !== method.toUpperCase()) continue;
    const names = [];
    const pattern = new RegExp(
      `^${route.path.replace(/:([a-zA-Z]+)/g, (_, name) => {
        names.push(name);
        return '([^/]+)';
      })}$`,
    );
    const match = path.match(pattern);
    if (match) {
      return {
        handler: route.handler,
        params: Object.fromEntries(names.map((name, i) => [name, decodeURIComponent(match[i + 1])])),
      };
    }
  }
  return null;
};
