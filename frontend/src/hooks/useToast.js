import { useContext } from 'react';
import { ToastContext } from '../context/toast-context';

/**
 * Hiển thị toast.
 * @example
 *   const toast = useToast();
 *   toast.success('Đã lưu');
 *   toast.error('Không lưu được');
 *   toast.success('Đã xoá', { action: { label: 'Hoàn tác', onClick: undo } });
 * @returns {{ success: Function, error: Function, info: Function }}
 */
export default function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast phải được dùng bên trong <ToastProvider>');
  return context;
}
