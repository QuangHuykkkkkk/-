import { Link } from 'react-router-dom';
import useMediaQuery from '../../hooks/useMediaQuery';
import './ReviewQueue.css';

/**
 * Bố cục hàng đợi duyệt (dùng chung: duyệt xác minh, kiểm duyệt tin…).
 * - ≥ 1200px: danh sách (col-xl-3) | nội dung (col-xl-6) | thanh quyết định dính (col-xl-3).
 * - < 1200px: danh sách là trang riêng; khi đã chọn một mục thì hiện nội dung + quyết định, có nút quay lại.
 *
 * @param {object} props
 * @param {React.ReactNode} props.list
 * @param {React.ReactNode} props.content
 * @param {React.ReactNode} props.decision
 * @param {boolean} props.hasSelection    Đang xem một mục (có :id trên URL)
 * @param {string} props.backTo           Đường dẫn về danh sách (giữ bộ lọc)
 * @param {string} props.backLabel
 */
export default function ReviewQueueLayout({ list, content, decision, hasSelection, backTo, backLabel }) {
  const isXl = useMediaQuery('(min-width: 1200px)');

  if (isXl) {
    return (
      <div className="row g-3 align-items-start">
        <div className="col-xl-3">{list}</div>
        <div className="col-xl-6">{content}</div>
        <div className="col-xl-3">
          <div className="queue-sticky">{decision}</div>
        </div>
      </div>
    );
  }

  if (!hasSelection) return list;

  return (
    <>
      <Link to={backTo} className="btn btn-sm btn-link px-0 mb-2">
        <i className="bi bi-chevron-left me-1" aria-hidden="true" />
        {backLabel}
      </Link>
      <div className="d-grid gap-3">
        {content}
        {decision}
      </div>
    </>
  );
}
