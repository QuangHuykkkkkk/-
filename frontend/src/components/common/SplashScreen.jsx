import { APP_NAME } from '../../config';
import vi from '../../i18n/vi';

/**
 * Màn hình chờ khi đang khôi phục phiên đăng nhập (logo + spinner).
 * Không có props.
 */
export default function SplashScreen() {
  return (
    <div className="min-vh-100 d-flex flex-column align-items-center justify-content-center gap-3" role="status" aria-live="polite">
      <span className="app-brand fs-4">
        <span className="app-brand-mark" aria-hidden="true">
          <i className="bi bi-briefcase-fill" />
        </span>
        {APP_NAME}
      </span>
      <div className="spinner-border text-primary-emphasis" aria-hidden="true" />
      <span className="visually-hidden">{vi.auth.splash}</span>
    </div>
  );
}
