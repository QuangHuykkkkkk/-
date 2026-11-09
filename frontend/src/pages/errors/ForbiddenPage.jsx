import { Link } from 'react-router-dom';
import { ROLE_HOME } from '../../config';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import ErrorView from './ErrorView';

/** 403 — sai vai trò. */
export default function ForbiddenPage() {
  useDocumentTitle(vi.errors.forbiddenTitle);
  const { user } = useAuth();
  const home = user ? (ROLE_HOME[user.role] ?? '/') : '/';

  return (
    <ErrorView
      icon="bi-shield-lock"
      code="403"
      tone="warning"
      title={vi.errors.forbiddenTitle}
      description={vi.errors.forbiddenText}
      actions={
        <Link to={home} className="btn btn-primary">
          {user ? vi.common.myArea : vi.common.backHome}
        </Link>
      }
    />
  );
}
