import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listCatalog } from '../../../api/catalogApi';
import EmptyState from '../../../components/common/EmptyState';
import Pagination from '../../../components/common/Pagination';
import useDebounce from '../../../hooks/useDebounce';
import useFetch from '../../../hooks/useFetch';
import useMediaQuery from '../../../hooks/useMediaQuery';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import CatalogItemModal from './CatalogItemModal';
import { TABLE_CONFIG } from './catalogConfig';
import useCatalogToggle from './useCatalogToggle';

const t = vi.catalog;
const PAGE_SIZE = 20;
const STATUS_PARAM = { 'dang-dung': 'active', 'ngung-dung': 'inactive' };

/** Vài dòng giữ chỗ khi đang tải */
function TableSkeleton({ columns }) {
  return (
    <tbody className="placeholder-glow" aria-hidden="true">
      {Array.from({ length: 6 }, (_, row) => (
        <tr key={row}>
          {Array.from({ length: columns }, (_, col) => (
            <td key={col}>
              <span className={`placeholder col-${col === 0 ? 8 : 5}`} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

/**
 * Tab danh mục dạng bảng (Ngành nghề, Kỹ năng, Loại hình, Loại giấy tờ, Lý do báo cáo).
 * Bộ lọc và số trang nằm trên URL: ?tab=&q=&trang_thai=&trang=
 * @param {{ type: string }} props
 */
export default function CatalogTableTab({ type }) {
  const config = TABLE_CONFIG[type];
  const toast = useToast();
  const searchId = useId();
  const statusId = useId();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get('q') ?? '';
  const statusParam = searchParams.get('trang_thai') ?? '';
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);

  // Ô tìm kiếm: debounce 300ms rồi ghi lên URL
  const [searchInput, setSearchInput] = useState(q);
  const debouncedSearch = useDebounce(searchInput.trim(), 300);
  useEffect(() => setSearchInput(q), [q]); // đồng bộ khi bấm Back/Forward
  useEffect(() => {
    if (debouncedSearch === q) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (debouncedSearch) next.set('q', debouncedSearch);
        else next.delete('q');
        next.delete('trang');
        return next;
      },
      { replace: true },
    );
  }, [debouncedSearch, q, setSearchParams]);

  const setStatus = (value) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set('trang_thai', value);
      else next.delete('trang_thai');
      next.delete('trang');
      return next;
    });

  const clearFilters = () => {
    setSearchInput('');
    setSearchParams((prev) => new URLSearchParams({ tab: prev.get('tab') ?? '' }));
  };

  const { data, loading, error, reload, setData } = useFetch(
    () => listCatalog(type, { q, status: STATUS_PARAM[statusParam] ?? 'all', page, pageSize: PAGE_SIZE }),
    [type, q, statusParam, page],
  );

  // Ngành cấp 1 cho ô "Ngành cha"
  const parents = useFetch(
    () => (type === 'industries' ? listCatalog(type, { level: 1, status: 'all', pageSize: 200 }) : Promise.resolve(null)),
    [type],
  );

  // Điện thoại: "Xem thêm" nối thêm trang sau vào danh sách
  const [rows, setRows] = useState([]);
  useEffect(() => {
    if (!data) return;
    setRows((prev) => {
      if (isDesktop || page === 1) return data.items;
      const ids = new Set(prev.map((x) => x.id));
      return [...prev, ...data.items.filter((x) => !ids.has(x.id))];
    });
  }, [data, isDesktop, page]);

  const patchItem = (updated) => {
    setRows((prev) => prev.map((x) => (x.id === updated.id ? { ...x, ...updated } : x)));
    setData((prev) => (prev ? { ...prev, items: prev.items.map((x) => (x.id === updated.id ? { ...x, ...updated } : x)) } : prev));
  };

  const { requestToggle, pendingId, conflict, clearConflict, dialog } = useCatalogToggle(type, { onUpdated: patchItem });
  const [modal, setModal] = useState({ show: false, item: null });

  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const filtered = Boolean(q || statusParam);
  const columnCount = config.columns.length + 2;
  const showSkeleton = loading && !data;

  return (
    <div>
      <div className="row g-2 align-items-end mb-3">
        <div className="col-12 col-md-6 col-lg-5">
          <label htmlFor={searchId} className="form-label small fw-medium mb-1">
            {t.search}
          </label>
          <div className="input-group">
            <span className="input-group-text bg-body" aria-hidden="true">
              <i className="bi bi-search" />
            </span>
            <input
              id={searchId}
              type="search"
              className="form-control"
              placeholder={t.searchPlaceholder}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
        </div>
        <div className="col-7 col-md-3 col-lg-2">
          <label htmlFor={statusId} className="form-label small fw-medium mb-1">
            {t.statusFilter}
          </label>
          <select id={statusId} className="form-select" value={statusParam} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t.statusAll}</option>
            <option value="dang-dung">{t.statusActive}</option>
            <option value="ngung-dung">{t.statusInactive}</option>
          </select>
        </div>
        <div className="col-5 col-md-auto ms-md-auto text-end">
          <button type="button" className="btn btn-primary" onClick={() => setModal({ show: true, item: null })}>
            <i className="bi bi-plus-lg me-1" aria-hidden="true" />
            {t.add}
          </button>
        </div>
      </div>

      {conflict && (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2" role="alert">
          <i className="bi bi-exclamation-triangle-fill" aria-hidden="true" />
          <span className="flex-grow-1">{t.conflict}</span>
          <button
            type="button"
            className="btn btn-sm btn-warning"
            onClick={() => {
              clearConflict();
              reload();
            }}
          >
            {t.reload}
          </button>
        </div>
      )}

      {error && (
        <div className="alert alert-danger d-flex flex-wrap align-items-center gap-2" role="alert">
          <i className="bi bi-exclamation-octagon-fill" aria-hidden="true" />
          <span className="flex-grow-1">
            {t.loadError} {error.message}
          </span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
            {vi.common.retry}
          </button>
        </div>
      )}

      {!error && !loading && data && rows.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={filtered ? 'bi-search' : 'bi-tags'}
            title={filtered ? t.emptyFilteredTitle : t.emptyTitle}
            description={filtered ? t.emptyFilteredText : t.emptyText}
            action={
              filtered && (
                <button type="button" className="btn btn-outline-primary" onClick={clearFilters}>
                  {t.clearFilters}
                </button>
              )
            }
          />
        </div>
      ) : (
        !error && (
          <>
            <div className="d-flex justify-content-between align-items-center small text-body-secondary mb-2" aria-live="polite">
              <span>{data ? t.total(total) : ' '}</span>
              {loading && data && <span className="spinner-border spinner-border-sm" role="status" aria-label={vi.common.loading} />}
            </div>
            <div className="table-responsive border rounded-3 bg-body">
              <table className={`table table-hover align-middle mb-0 catalog-table ${loading && data ? 'is-refreshing' : ''}`}>
                <thead className="table-light">
                  <tr>
                    {config.columns.map((col) => (
                      <th key={col.key} scope="col" className={`text-nowrap ${col.className ?? ''}`}>
                        {col.label}
                      </th>
                    ))}
                    <th scope="col" className="text-nowrap">
                      {t.columns.status}
                    </th>
                    <th scope="col" className="text-end text-nowrap">
                      {t.actions}
                    </th>
                  </tr>
                </thead>
                {showSkeleton ? (
                  <TableSkeleton columns={columnCount} />
                ) : (
                  <tbody>
                    {rows.map((item) => (
                      <tr key={item.id} className={item.isActive ? '' : 'catalog-row-inactive'}>
                        {config.columns.map((col) => (
                          <td key={col.key} className={col.className}>
                            {col.render(item)}
                          </td>
                        ))}
                        <td>
                          <div className="form-check form-switch m-0 text-nowrap">
                            <input
                              className="form-check-input"
                              type="checkbox"
                              role="switch"
                              id={`${type}-active-${item.id}`}
                              checked={item.isActive}
                              disabled={pendingId === item.id}
                              onChange={() => requestToggle(item)}
                              aria-label={t.toggle(item.name)}
                            />
                            <span className="small ms-1" aria-hidden="true">
                              {item.isActive ? t.active : t.inactive}
                            </span>
                          </div>
                        </td>
                        <td className="text-end">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => setModal({ show: true, item })}
                            aria-label={t.editItem(item.name)}
                          >
                            <i className="bi bi-pencil me-1" aria-hidden="true" />
                            {t.edit}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                )}
              </table>
            </div>
            <div className="mt-3">
              <Pagination totalPages={totalPages} loading={loading} />
            </div>
          </>
        )
      )}

      {dialog}

      <CatalogItemModal
        show={modal.show}
        type={type}
        item={modal.item}
        parentOptions={parents.data?.items ?? []}
        onHide={() => setModal((prev) => ({ ...prev, show: false }))}
        onSaved={(saved, isNew) => {
          setModal((prev) => ({ ...prev, show: false }));
          toast.success(isNew ? vi.catalog.modal.created(saved.name) : vi.catalog.modal.updated(saved.name));
          if (isNew || type === 'industries') {
            reload();
            parents.reload();
          } else {
            patchItem(saved);
          }
        }}
        onConflictReload={() => {
          setModal((prev) => ({ ...prev, show: false }));
          reload();
        }}
      />
    </div>
  );
}
