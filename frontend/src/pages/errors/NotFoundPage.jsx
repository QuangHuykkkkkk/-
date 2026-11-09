import { Link, useNavigate } from 'react-router-dom';
import { ROLE_HOME } from '../../config';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import ErrorView from './ErrorView';

/** 404 — không tìm thấy trang. */
export default function NotFoundPage() {
  useDocumentTitle(vi.errors.notFoundTitle);
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <ErrorView
      icon="bi-signpost-split"
      code="404"
      title={vi.errors.notFoundTitle}
      description={vi.errors.notFoundText}
      actions={
        <>
          <Link to={user ? (ROLE_HOME[user.role] ?? '/') : '/'} className="btn btn-primary">
            {user ? vi.common.myArea : vi.common.backHome}
          </Link>
          <button type="button" className="btn btn-outline-secondary" onClick={() => navigate(-1)}>
            {vi.common.goBack}
          </button>
        </>
      }
    />
  );
}
