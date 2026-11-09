import { useContext } from 'react';
import { AuthContext } from '../context/auth-context';

/**
 * @returns {{
 *   user: object|null,
 *   status: 'loading'|'authenticated'|'guest',
 *   login: Function, logout: Function, register: Function, verifyEmail: Function, setUser: Function
 * }}
 */
export default function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth phải được dùng bên trong <AuthProvider>');
  return context;
}
