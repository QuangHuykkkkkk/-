import { Link } from 'react-router-dom';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import ErrorView from './ErrorView';

/** Tin tuyển dụng không còn tồn tại. */
export default function JobGonePage() {
  useDocumentTitle(vi.errors.jobGoneTitle);
  return (
    <ErrorView
      icon="bi-file-earmark-x"
      title={vi.errors.jobGoneTitle}
      description={vi.errors.jobGoneText}
      actions={
        <>
          <Link to="/viec-lam" className="btn btn-primary">
            {vi.errors.findOtherJobs}
          </Link>
          <Link to="/" className="btn btn-outline-secondary">
            {vi.common.backHome}
          </Link>
        </>
      }
    />
  );
}
