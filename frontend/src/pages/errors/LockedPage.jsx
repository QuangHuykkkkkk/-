import { Link, useLocation } from 'react-router-dom';
import { SUPPORT_CONTACT } from '../../config';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useLogout from '../../hooks/useLogout';
import vi from '../../i18n/vi';
import ErrorView from './ErrorView';

/** Tài khoản bị khoá — hiện lý do và kênh liên hệ hỗ trợ. */
export default function LockedPage() {
  useDocumentTitle(vi.errors.lockedTitle);
  const location = useLocation();
  const { user } = useAuth();
  const logout = useLogout();
  const reason = location.state?.lockReason ?? (user?.status === 'locked' ? user.lockReason : null);

  return (
    <ErrorView
      icon="bi-lock-fill"
      tone="danger"
      title={vi.errors.lockedTitle}
      description={vi.errors.lockedText}
      actions={
        user ? (
          <button type="button" className="btn btn-outline-secondary" onClick={logout}>
            {vi.common.logout}
          </button>
        ) : (
          <Link to="/" className="btn btn-outline-secondary">
            {vi.common.backHome}
          </Link>
        )
      }
    >
      <div className="alert alert-danger text-start" role="alert">
        {reason ? (
          <>
            <span className="fw-semibold">{vi.errors.lockedReason}:</span> {reason}
          </>
        ) : (
          vi.errors.lockedNoReason
        )}
      </div>
      <div className="card text-start">
        <div className="card-body">
          <p className="small mb-2">{vi.errors.lockedContact}</p>
          <ul className="list-unstyled mb-0 d-grid gap-1">
            <li>
              <i className="bi bi-envelope me-2" aria-hidden="true" />
              <a href={`mailto:${SUPPORT_CONTACT.email}`}>{SUPPORT_CONTACT.email}</a>
            </li>
            <li>
              <i className="bi bi-telephone me-2" aria-hidden="true" />
              <a href={`tel:${SUPPORT_CONTACT.phone.replace(/\s/g, '')}`}>{SUPPORT_CONTACT.phone}</a>
            </li>
          </ul>
        </div>
      </div>
    </ErrorView>
  );
}
