import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listCatalog } from '../../../api/catalogApi';
import useDebounce from '../../../hooks/useDebounce';
import useFetch from '../../../hooks/useFetch';
import useMediaQuery from '../../../hooks/useMediaQuery';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import CatalogItemModal from './CatalogItemModal';
import LocationColumn from './LocationColumn';
import LocationImportModal from './LocationImportModal';
import useCatalogToggle from './useCatalogToggle';

const t = vi.catalog;
const levels = t.locations.levels;
const toId = (value) => (value ? Number(value) : null);

/**
 * Tab Khu vực: cây 2 cấp Tỉnh/Thành phố → Phường/Xã/Đặc khu (đơn vị hành chính từ 01/07/2025).
 * ≥ 992px: 2 cột cạnh nhau. Nhỏ hơn: lần lượt từng cấp, có nút quay lại.
 * Lựa chọn nằm trên URL: ?tab=khu-vuc&tinh=<id>
 */
export default function LocationsTab() {
  const toast = useToast();
  const isDesktop = useMediaQuery('(min-width: 992px)');
  const [searchParams, setSearchParams] = useSearchParams();
  const provinceId = toId(searchParams.get('tinh'));

  const [filters, setFilters] = useState({ province: '', ward: '' });
  const fProvince = useDebounce(filters.province.trim(), 300);
  const fWard = useDebounce(filters.ward.trim(), 300);

  const list = (parentId, q) => listCatalog('locations', { parentId: parentId ?? '', q, status: 'all', pageSize: 500 });
  const provinces = useFetch(() => list(null, fProvince), [fProvince]);
  const wards = useFetch(() => (provinceId ? list(provinceId, fWard) : Promise.resolve(null)), [provinceId, fWard]);

  const province = provinces.data?.items.find((x) => x.id === provinceId);

  const patch = (updated) => {
    for (const source of [provinces, wards]) {
      source.setData((prev) =>
        prev ? { ...prev, items: prev.items.map((x) => (x.id === updated.id ? { ...x, ...updated } : x)) } : prev,
      );
    }
  };
  const reloadAll = () => {
    provinces.reload();
    wards.reload();
  };

  const { requestToggle, pendingId, conflict, clearConflict, dialog } = useCatalogToggle('locations', { onUpdated: patch });
  const [modal, setModal] = useState({ show: false, item: null, parent: null, level: 'province' });
  const [importOpen, setImportOpen] = useState(false);

  const select = (params) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams({ tab: prev.get('tab') ?? 'khu-vuc' });
      Object.entries(params).forEach(([key, value]) => value && next.set(key, String(value)));
      return next;
    });

  const setFilter = (key) => (value) => setFilters((prev) => ({ ...prev, [key]: value }));
  const openAdd = (level, parent) => setModal({ show: true, item: null, parent, level });
  const openEdit = (level) => (item) => setModal({ show: true, item, parent: null, level });

  const common = { onToggle: requestToggle, pendingId };

  const columns = {
    province: (
      <LocationColumn
        level="province"
        enabled
        data={provinces.data}
        loading={provinces.loading}
        error={provinces.error}
        onRetry={provinces.reload}
        filter={filters.province}
        onFilterChange={setFilter('province')}
        selectedId={provinceId}
        onSelect={(item) => select({ tinh: item.id })}
        onAdd={() => openAdd('province', null)}
        onEdit={openEdit('province')}
        {...common}
      />
    ),
    ward: (
      <LocationColumn
        level="ward"
        subtitle={province?.name}
        enabled={Boolean(provinceId)}
        emptyHint={t.locations.pickProvince}
        data={wards.data}
        loading={wards.loading}
        error={wards.error}
        onRetry={wards.reload}
        filter={filters.ward}
        onFilterChange={setFilter('ward')}
        onAdd={() => openAdd('ward', province)}
        onEdit={openEdit('ward')}
        backButton={
          !isDesktop && (
            <button type="button" className="btn btn-sm btn-link px-0" onClick={() => select({})}>
              <i className="bi bi-chevron-left me-1" aria-hidden="true" />
              {t.locations.back(levels.province)}
            </button>
          )
        }
        {...common}
      />
    ),
  };

  return (
    <div>
      <div className="d-flex justify-content-end mb-3">
        <button type="button" className="btn btn-outline-primary" onClick={() => setImportOpen(true)}>
          <i className="bi bi-filetype-csv me-1" aria-hidden="true" />
          {t.locations.import}
        </button>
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
              reloadAll();
            }}
          >
            {t.reload}
          </button>
        </div>
      )}

      {isDesktop ? (
        <div className="row g-3">
          <div className="col-lg-5">{columns.province}</div>
          <div className="col-lg-7">{columns.ward}</div>
        </div>
      ) : (
        // Điện thoại: chỉ hiện cấp sâu nhất đang xem
        columns[provinceId ? 'ward' : 'province']
      )}

      {dialog}

      <CatalogItemModal
        show={modal.show}
        type="locations"
        item={modal.item}
        fixedParent={modal.item ? null : modal.parent}
        levelLabel={levels[modal.level]}
        onHide={() => setModal((prev) => ({ ...prev, show: false }))}
        onSaved={(saved, isNew) => {
          setModal((prev) => ({ ...prev, show: false }));
          toast.success(isNew ? t.modal.created(saved.name) : t.modal.updated(saved.name));
          if (isNew) reloadAll();
          else patch(saved);
        }}
        onConflictReload={() => {
          setModal((prev) => ({ ...prev, show: false }));
          reloadAll();
        }}
      />

      <LocationImportModal show={importOpen} onHide={() => setImportOpen(false)} onImported={reloadAll} />
    </div>
  );
}
