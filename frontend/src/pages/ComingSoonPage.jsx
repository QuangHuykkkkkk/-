import { Link, useNavigate } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState';
import useDocumentTitle from '../hooks/useDocumentTitle';
import vi from '../i18n/vi';

/** Trang tạm cho các màn hình nghiệp vụ chưa xây dựng (ngoài phạm vi Đợt 0). */
export default function ComingSoonPage() {
  useDocumentTitle(vi.comingSoon.title);
  const navigate = useNavigate();

  return (
    <div className="app-container py-5">
      <EmptyState
        icon="bi-cone-striped"
        title={vi.comingSoon.title}
        description={vi.comingSoon.description}
        action={
          <div className="d-flex flex-wrap justify-content-center gap-2">
            <button type="button" className="btn btn-outline-secondary" onClick={() => navigate(-1)}>
              <i className="bi bi-arrow-left me-1" aria-hidden="true" />
              {vi.common.goBack}
            </button>
            <Link to="/" className="btn btn-primary">
              {vi.common.backHome}
            </Link>
          </div>
        }
      />
    </div>
  );
}
