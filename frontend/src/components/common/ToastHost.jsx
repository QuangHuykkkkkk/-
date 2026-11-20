import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToastContext } from '../../context/toast-context';
import vi from '../../i18n/vi';
import { Toast } from '../../utils/bootstrap';

const VARIANTS = {
  success: { icon: 'bi-check-circle-fill', className: 'text-success-emphasis' },
  error: { icon: 'bi-exclamation-octagon-fill', className: 'text-danger-emphasis' },
  info: { icon: 'bi-info-circle-fill', className: 'text-primary-emphasis' },
};

/**
 * Một toast Bootstrap. Instance tạo khi mount, dispose khi unmount.
 * @param {{ toast: { id: number, type: string, message: string, action?: { label: string, onClick: Function } }, onHidden: Function }} props
 */
function ToastItem({ toast, onHidden }) {
  const ref = useRef(null);
  const instanceRef = useRef(null);
  const variant = VARIANTS[toast.type] ?? VARIANTS.info;

  useEffect(() => {
    const element = ref.current;
    const instance = Toast.getOrCreateInstance(element, { delay: toast.delay ?? (toast.action ? 7000 : 5000) });
    instanceRef.current = instance;
    const handleHidden = () => onHidden(toast.id);
    element.addEventListener('hidden.bs.toast', handleHidden);
    // Hiện ở frame kế tiếp: nếu effect bị dọn ngay (StrictMode mount 2 lần) thì huỷ được,
    // tránh callback chuyển cảnh của Bootstrap chạy trên instance đã dispose.
    const frame = requestAnimationFrame(() => instance.show());
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener('hidden.bs.toast', handleHidden);
      instance.dispose();
    };
  }, [toast.id, toast.action, toast.delay, onHidden]);

  const handleAction = () => {
    toast.action.onClick();
    instanceRef.current?.hide();
  };

  return (
    <div
      ref={ref}
      className="toast align-items-center border-0 shadow"
      role={toast.type === 'error' ? 'alert' : 'status'}
      aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
    >
      <div className="d-flex align-items-center">
        <div className="toast-body d-flex align-items-start gap-2 flex-grow-1">
          <i className={`bi ${variant.icon} ${variant.className} fs-5`} aria-hidden="true" />
          <span>{toast.message}</span>
        </div>
        {toast.action && (
          <button type="button" className="btn btn-sm btn-link fw-semibold" onClick={handleAction}>
            {toast.action.label}
          </button>
        )}
        <button type="button" className="btn-close me-2" data-bs-dismiss="toast" aria-label={vi.common.close} />
      </div>
    </div>
  );
}

/**
 * Cung cấp useToast() và vùng hiển thị toast (góc dưới bên phải).
 * @param {{ children: React.ReactNode }} props
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const remove = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((type, message, options = {}) => {
    const id = nextId.current;
    nextId.current += 1;
    setToasts((list) => [...list, { id, type, message, action: options.action, delay: options.delay }]);
    return id;
  }, []);

  const api = useMemo(
    () => ({
      success: (message, options) => push('success', message, options),
      error: (message, options) => push('error', message, options),
      info: (message, options) => push('info', message, options),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-container position-fixed bottom-0 end-0 p-3 app-toast-region" role="region" aria-label={vi.toast.region}>
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onHidden={remove} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export default ToastProvider;
