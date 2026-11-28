import vi from '../../i18n/vi';
import { formatDateTime, timeAgo } from '../../utils/format';
import { iconOf, toneOf } from './notificationMeta';
import './Notifications.css';

const t = vi.notifications;

/**
 * Một thông báo: icon theo loại (màu theo nhóm), tiêu đề (đậm nếu chưa đọc), một dòng nội dung, thời gian tương đối,
 * chấm xanh nếu chưa đọc. Có linkUrl → cả mục là nút: đánh dấu đã đọc rồi chuyển trang.
 * Không có linkUrl → không phải liên kết; chưa đọc thì có nút nhỏ "Đánh dấu đã đọc".
 * @param {object} props
 * @param {object} props.item
 * @param {(item) => void} props.onOpen
 * @param {(item) => void} props.onMarkRead
 * @param {boolean} [props.full=false]   Trang /thong-bao: nội dung hiện đầy đủ
 * @param {React.ReactNode} [props.leading]  Ô chọn (trang /thong-bao)
 */
export default function NotificationItem({ item, onOpen, onMarkRead, full = false, leading = null }) {
  const unread = !item.isRead;
  const inner = (
    <>
      <span className={`notification-icon badge-soft badge-soft-${toneOf(item)}`} aria-hidden="true">
        <i className={`bi ${iconOf(item)}`} />
      </span>
      <span className="notification-text min-w-0">
        <span className={`notification-title ${unread ? 'fw-bold' : ''}`}>{item.title}</span>
        {item.body && <span className={`notification-body ${full ? '' : 'text-truncate'}`}>{item.body}</span>}
        <span className="notification-time" title={formatDateTime(item.createdAt)}>
          {timeAgo(item.createdAt)}
        </span>
      </span>
      {unread && (
        <>
          <span className="notification-dot" aria-hidden="true" />
          <span className="visually-hidden">{t.unread}</span>
        </>
      )}
    </>
  );

  return (
    <li className={`notification-item ${unread ? 'is-unread' : ''}`}>
      {leading}
      {item.linkUrl ? (
        <button type="button" className="notification-main" onClick={() => onOpen(item)}>
          {inner}
        </button>
      ) : (
        <div className="notification-main is-static">
          {inner}
          {unread && (
            <button type="button" className="btn btn-sm btn-link notification-mark p-0" onClick={() => onMarkRead(item)} aria-label={`${t.markRead}: ${item.title}`}>
              <i className="bi bi-check2" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </li>
  );
}
