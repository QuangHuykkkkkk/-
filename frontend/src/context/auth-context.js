import { createContext } from 'react';

/**
 * Context phiên đăng nhập. Giá trị do <AuthProvider> (AuthContext.jsx) cung cấp,
 * đọc bằng hook useAuth().
 */
export const AuthContext = createContext(null);
