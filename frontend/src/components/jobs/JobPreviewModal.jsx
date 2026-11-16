import AppModal from '../common/AppModal';
import JobDetailView from './JobDetailView';

/**
 * Xem trước tin toàn màn hình — render đúng JobDetailView của trang công khai.
 * @param {object} props
 * @param {boolean} props.show
 * @param {string} props.title
 * @param {object|null} props.job
 * @param {object} props.employer
 * @param {() => void} props.onHide
 */
export default function JobPreviewModal({ show, title, job, employer, onHide }) {
  return (
    <AppModal show={show} size="fullscreen" title={title} onHide={onHide}>
      {job && (
        <div className="py-2">
          <JobDetailView job={job} employer={employer} mode="preview" />
        </div>
      )}
    </AppModal>
  );
}
