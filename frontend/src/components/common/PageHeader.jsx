import { Link } from 'react-router-dom';
import vi from '../../i18n/vi';

/**
 * Tiêu đề trang + breadcrumb + vùng nút hành động.
 *
 * @param {object} props
 * @param {string} props.title
 * @param {React.ReactNode} [props.subtitle]
 * @param {{ label: string, to?: string }[]} [props.breadcrumbs=[]]  Mục cuối là trang hiện tại
 * @param {React.ReactNode} [props.actions]
 */
export default function PageHeader({ title, subtitle, breadcrumbs = [], actions }) {
  return (
    <header className="mb-4">
      {breadcrumbs.length > 0 && (
        <nav aria-label={vi.common.breadcrumb}>
          <ol className="breadcrumb small mb-2">
            {breadcrumbs.map((item, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <li
                  key={`${item.label}-${index}`}
                  className={`breadcrumb-item ${isLast ? 'active' : ''}`}
                  aria-current={isLast ? 'page' : undefined}
                >
                  {item.to && !isLast ? <Link to={item.to}>{item.label}</Link> : item.label}
                </li>
              );
            })}
          </ol>
        </nav>
      )}
      <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
        <div>
          <h1 className="h3 fw-bold mb-1">{title}</h1>
          {subtitle && <p className="text-body-secondary mb-0">{subtitle}</p>}
        </div>
        {actions && <div className="d-flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}
