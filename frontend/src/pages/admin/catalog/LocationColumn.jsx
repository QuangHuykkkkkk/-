import { useId } from 'react';
import vi from '../../../i18n/vi';

const t = vi.catalog;

/**
 * Một cột trong cây khu vực (tỉnh | quận | phường).
 *
 * @param {object} props
 * @param {'province'|'district'|'ward'} props.level
 * @param {string} [props.subtitle]        Tên cấp cha đang chọn
 * @param {boolean} props.enabled          false = chưa chọn cấp cha
 * @param {string} props.emptyHint         Gợi ý khi chưa chọn cấp cha
 * @param {{ items: object[], total: number }|null} props.data
 * @param {boolean} props.loading
 * @param {object|null} props.error
 * @param {() => void} props.onRetry
 * @param {string} props.filter
 * @param {(value: string) => void} props.onFilterChange
 * @param {number|null} [props.selectedId]
 * @param {(item: object) => void} [props.onSelect]  Bỏ trống = cấp cuối (không chọn được)
 * @param {() => void} props.onAdd
 * @param {(item: object) => void} props.onEdit
 * @param {(item: object) => void} props.onToggle
 * @param {number|null} props.pendingId
 * @param {React.ReactNode} [props.backButton]  Nút quay lại (giao diện điện thoại)
 */
export default function LocationColumn({
  level,
  subtitle,
  enabled,
  emptyHint,
  data,
  loading,
  error,
  onRetry,
  filter,
  onFilterChange,
  selectedId,
  onSelect,
  onAdd,
  onEdit,
  onToggle,
  pendingId,
  backButton,
}) {
  const filterId = useId();
  const title = t.locations.levels[level];
  const items = data?.items ?? [];

  return (
    <section className="card h-100 location-column" aria-label={title}>
      <div className="card-header bg-body d-flex align-items-center gap-2 flex-wrap">
        {backButton}
        <div className="flex-grow-1 min-w-0">
          <h3 className="h6 fw-bold mb-0">
            {title}
            {data && <span className="badge text-bg-light border ms-2">{data.total}</span>}
          </h3>
          {subtitle && <div className="small text-body-secondary text-truncate">{subtitle}</div>}
        </div>
        <button type="button" className="btn btn-sm btn-outline-primary" onClick={onAdd} disabled={!enabled}>
          <i className="bi bi-plus-lg me-1" aria-hidden="true" />
          {t.add}
          <span className="visually-hidden"> {title.toLowerCase()}</span>
        </button>
      </div>

      {enabled && (
        <div className="p-2 border-bottom">
          <label htmlFor={filterId} className="visually-hidden">
            {t.locations.filter(title)}
          </label>
          <input
            id={filterId}
            type="search"
            className="form-control form-control-sm"
            placeholder={t.locations.filter(title)}
            value={filter}
            onChange={(e) => onFilterChange(e.target.value)}
          />
        </div>
      )}

      <div className="location-column-body">
        {!enabled && <p className="text-body-secondary small p-3 mb-0">{emptyHint}</p>}

        {enabled && error && (
          <div className="alert alert-danger m-2 py-2 small d-flex align-items-center gap-2" role="alert">
            <span className="flex-grow-1">{t.loadError}</span>
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={onRetry}>
              {vi.common.retry}
            </button>
          </div>
        )}

        {enabled && !error && loading && !data && (
          <ul className="list-group list-group-flush placeholder-glow" aria-hidden="true">
            {Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="list-group-item">
                <span className="placeholder col-7" />
              </li>
            ))}
          </ul>
        )}

        {enabled && !error && data && items.length === 0 && (
          <p className="text-body-secondary small p-3 mb-0">{t.locations.noChildren}</p>
        )}

        {enabled && !error && items.length > 0 && (
          <ul className="list-group list-group-flush">
            {items.map((item) => {
              const selected = selectedId === item.id;
              const label = (
                <>
                  <span className={`d-block fw-medium text-truncate ${item.isActive ? '' : 'text-body-secondary'}`}>
                    {item.name}
                    {!item.isActive && <span className="badge rounded-pill badge-soft badge-soft-neutral ms-2">{t.inactive}</span>}
                  </span>
                  <span className="d-block small text-body-secondary">
                    <code className="text-body-secondary">{item.code}</code>
                    {onSelect && ` · ${t.locations.children(item.childCount ?? 0)}`}
                  </span>
                </>
              );
              return (
                <li key={item.id} className={`list-group-item d-flex align-items-center gap-2 location-row ${selected ? 'is-selected' : ''}`}>
                  {onSelect ? (
                    <button
                      type="button"
                      className="location-row-main"
                      aria-current={selected ? 'true' : undefined}
                      onClick={() => onSelect(item)}
                    >
                      {label}
                    </button>
                  ) : (
                    <div className="location-row-main">{label}</div>
                  )}
                  <div className="form-check form-switch m-0">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      role="switch"
                      checked={item.isActive}
                      disabled={pendingId === item.id}
                      onChange={() => onToggle(item)}
                      aria-label={t.toggle(item.name)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-link text-body-secondary icon-btn"
                    onClick={() => onEdit(item)}
                    aria-label={t.editItem(item.name)}
                  >
                    <i className="bi bi-pencil" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
