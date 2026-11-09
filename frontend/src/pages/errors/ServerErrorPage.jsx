import { Link } from 'react-router-dom';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import ErrorView from './ErrorView';

/** 500 — lỗi hệ thống (cũng dùng làm errorElement của router). */
export default function ServerErrorPage() {
  useDocumentTitle(vi.errors.serverTitle);

  return (
    <ErrorView
      icon="bi-cloud-slash"
      code="500"
      tone="danger"
      title={vi.errors.serverTitle}
      description={vi.errors.serverText}
      actions={
        <>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            {vi.errors.reload}
          </button>
          <Link to="/" className="btn btn-outline-secondary">
            {vi.common.backHome}
          </Link>
        </>
      }
    />
  );
}
