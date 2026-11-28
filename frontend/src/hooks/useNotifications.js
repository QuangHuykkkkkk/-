import { useContext } from 'react';
import { NotificationContext } from '../context/notification-context';

/**
 * @returns {{
 *   enabled: boolean, count: number, refresh: () => Promise<void>,
 *   markRead: (n) => Promise<void>, markMany: (ids) => Promise<number>, markAll: () => Promise<void>,
 *   open: (n) => Promise<void>, tick: number
 * }}
 */
export default function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error('useNotifications phải được dùng bên trong <NotificationsRoot>');
  return context;
}
