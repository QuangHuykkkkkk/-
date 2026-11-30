import { useCallback, useEffect, useMemo, useState } from 'react';
import * as authApi from '../api/authApi';
import { setAccessToken, setAccountLockedHandler, setSessionExpiredHandler } from '../api/client';
import SplashScreen from '../components/common/SplashScreen';
import { AuthContext } from './auth-context';

/**
 * Quản lý phiên đăng nhập.
 *
 * Giá trị cung cấp qua useAuth():
 *   user      object|null   { id, email, role, status, emailVerifiedAt, lockReason, displayName }
 *   status    'loading' | 'authenticated' | 'guest'
 *   login({ email, password, remember }) → Promise<user>
 *   logout() → Promise<void>
 *   register({ email, password, role }) → Promise<{ userId }>
 *   verifyEmail({ email, otp }) → Promise<user>
 *   setUser(user)
 *
 * Khi khởi động: gọi /auth/me để khôi phục phiên (access token trống → interceptor tự gọi
 * /auth/refresh bằng cookie httpOnly). Trong lúc chờ hiện SplashScreen, không nháy trang đăng nhập.
 *
 * @param {{ children: React.ReactNode }} props
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');

  const startSession = useCallback(({ accessToken, user: nextUser }) => {
    setAccessToken(accessToken);
    setUser(nextUser);
    setStatus('authenticated');
    return nextUser;
  }, []);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setStatus('guest');
  }, []);

  useEffect(() => {
    // Refresh thất bại → xoá phiên; RequireAuth sẽ chuyển trang cần quyền về /dang-nhap
    setSessionExpiredHandler(clearSession);
    // Bị khoá khi đang dùng → RequireAuth chuyển sang trang "Tài khoản bị khoá" kèm lý do
    setAccountLockedHandler((lockReason) => setUser((current) => current && { ...current, status: 'locked', lockReason }));

    let cancelled = false;
    authApi
      .getMe()
      .then((me) => {
        if (cancelled) return;
        setUser(me);
        setStatus('authenticated');
      })
      .catch(() => {
        if (!cancelled) clearSession();
      });

    return () => {
      cancelled = true;
      setSessionExpiredHandler(null);
      setAccountLockedHandler(null);
    };
  }, [clearSession]);

  const login = useCallback(
    async ({ email, password, remember }) => startSession(await authApi.login({ email, password, remember })),
    [startSession],
  );

  const verifyEmail = useCallback(
    async ({ email, otp }) => startSession(await authApi.verifyEmail({ email, otp })),
    [startSession],
  );

  const register = useCallback((payload) => authApi.register(payload), []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Dù API lỗi vẫn xoá phiên phía giao diện
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({ user, status, login, logout, register, verifyEmail, setUser }),
    [user, status, login, logout, register, verifyEmail],
  );

  return (
    <AuthContext.Provider value={value}>
      {status === 'loading' ? <SplashScreen /> : children}
    </AuthContext.Provider>
  );
}

export default AuthProvider;
