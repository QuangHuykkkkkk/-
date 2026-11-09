import { Link } from 'react-router-dom';
import { APP_NAME } from '../config';

/**
 * Logo + tên nền tảng.
 * @param {object} props
 * @param {string} [props.to='/']
 * @param {boolean} [props.iconOnly=false]  Chỉ hiện biểu tượng (sidebar thu gọn)
 * @param {string} [props.className]
 */
export default function Brand({ to = '/', iconOnly = false, className = '' }) {
  return (
    <Link to={to} className={`app-brand ${className}`} aria-label={iconOnly ? APP_NAME : undefined}>
      <span className="app-brand-mark" aria-hidden="true">
        <i className="bi bi-briefcase-fill" />
      </span>
      {!iconOnly && <span>{APP_NAME}</span>}
    </Link>
  );
}
