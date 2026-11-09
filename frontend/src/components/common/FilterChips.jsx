import vi from '../../i18n/vi';

/**
 * Hiện các bộ lọc đang áp dụng; mỗi chip có nút ×, kèm nút "Xoá tất cả".
 *
 * @param {object} props
 * @param {{ key: string, label: string }[]} props.filters
 * @param {(key: string) => void} props.onRemove
 * @param {() => void} [props.onClearAll]
 */
export default function FilterChips({ filters, onRemove, onClearAll }) {
  if (!filters?.length) return null;

  return (
    <div className="d-flex flex-wrap align-items-center gap-2" role="group" aria-label={vi.filters.label}>
      {filters.map((filter) => (
        <span key={filter.key} className="badge rounded-pill badge-soft badge-soft-info badge-md ps-3 pe-1 py-1">
          {filter.label}
          <button
            type="button"
            className="btn btn-sm btn-link p-0 ms-1 text-reset filter-chip-remove"
            onClick={() => onRemove(filter.key)}
            aria-label={vi.filters.remove(filter.label)}
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </span>
      ))}
      {onClearAll && filters.length > 1 && (
        <button type="button" className="btn btn-sm btn-link" onClick={onClearAll}>
          {vi.filters.clearAll}
        </button>
      )}
    </div>
  );
}
