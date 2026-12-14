import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { countJobsWithout, searchJobs } from '../../api/publicApi';
import { getAvailability } from '../../api/studentApi';
import useStudent from '../../hooks/useStudent';
import { encodeCalendar as encodeSlots } from '../../utils/jobSearch';
import AreaSelect from '../../components/catalog/AreaSelect';
import { useCatalog } from '../../components/catalog/catalogCache';
import EmptyState from '../../components/common/EmptyState';
import FilterChips from '../../components/common/FilterChips';
import JobCard from '../../components/common/JobCard';
import ConnectedJobCard from '../../components/jobs/ConnectedJobCard';
import usePendingSave from '../../hooks/usePendingSave';
import Pagination from '../../components/common/Pagination';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useMediaQuery from '../../hooks/useMediaQuery';
import useMetaDescription from '../../hooks/useMetaDescription';
import vi from '../../i18n/vi';
import { disposeOverlay, Offcanvas } from '../../utils/bootstrap';
import { formatSalary } from '../../utils/format';
import {
  activeGroups,
  clearPanelFilters,
  EMPTY_FILTERS,
  panelFilterCount,
  parseSearchParams,
  toApiParams,
  toSearchParams,
  withoutGroup,
} from '../../utils/jobSearch';
import JobFilters from './JobFilters';
import './JobSearchPage.css';

const t = vi.jobSearch;
const PAGE_SIZE = 12;

/** Offcanvas toàn màn hình chứa bộ lọc (< 992px) */
function FiltersOffcanvas({ open, count, onClose, children, onApply, onClear }) {
  const ref = useRef(null);
  const instanceRef = useRef(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const element = ref.current;
    const instance = Offcanvas.getOrCreateInstance(element);
    instanceRef.current = instance;
    const onHidden = () => closeRef.current();
    element.addEventListener('hidden.bs.offcanvas', onHidden);
    return () => {
      element.removeEventListener('hidden.bs.offcanvas', onHidden);
      disposeOverlay(instance, element);
    };
  }, []);

  useEffect(() => {
    if (open) instanceRef.current?.show();
    else instanceRef.current?.hide();
  }, [open]);

  return (
    <div ref={ref} className="offcanvas offcanvas-bottom job-filters-offcanvas" tabIndex={-1} aria-labelledby={titleId}>
      <div className="offcanvas-header border-bottom">
        <h2 id={titleId} className="offcanvas-title h5 mb-0">
          {t.filtersButton(count)}
        </h2>
        <button type="button" className="btn-close" aria-label={vi.common.close} onClick={onClose} />
      </div>
      <div className="offcanvas-body">{children}</div>
      <div className="border-top p-3 d-flex gap-2">
        <button type="button" className="btn btn-outline-secondary flex-fill" onClick={onClear}>
          {t.clear}
        </button>
        <button type="button" className="btn btn-primary flex-fill" onClick={onApply}>
          {t.apply}
        </button>
      </div>
    </div>
  );
}

/** Gợi ý bỏ từng bộ lọc khi không có kết quả (gọi API đếm cho từng nhóm) */
function DropSuggestions({ filters, onDrop }) {
  const groups = activeGroups(filters);
  const apiParams = toApiParams({ ...filters, page: 1 });
  const key = JSON.stringify(apiParams);
  const counts = useFetch(
    () => Promise.all(groups.map((g) => countJobsWithout(g, apiParams).then((r) => [g, r.total]).catch(() => [g, null]))),
    [key],
  );
  if (!groups.length) return null;
  const list = (counts.data ?? []).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);

  return (
    <div className="d-flex flex-column align-items-center gap-2">
      {counts.loading && !counts.data && <span className="spinner-border spinner-border-sm" role="status" aria-label={vi.common.loading} />}
      {list.map(([group, n]) => (
        <button key={group} type="button" className="btn btn-outline-primary btn-sm" onClick={() => onDrop(group)}>
          {t.dropFilter(t.groupLabels[group], n)}
        </button>
      ))}
    </div>
  );
}

/** Tìm việc: /viec-lam — mọi bộ lọc nằm trên URL */
export default function JobSearchPage() {
  usePendingSave();
  useDocumentTitle(t.title);
  useMetaDescription(t.metaDescription);
  const keywordId = useId();
  const sortId = useId();
  const isDesktop = useMediaQuery('(min-width: 992px)');
  const [searchParams, setSearchParams] = useSearchParams();
  const queryString = searchParams.toString();
  const filters = useMemo(() => parseSearchParams(new URLSearchParams(queryString)), [queryString]);

  // ?khop-lich=1 ("Tìm việc hợp lịch"): sinh viên → đổi thành bộ lọc lịch theo lịch rảnh đã khai
  const { isStudent } = useStudent();
  const matchSchedule = searchParams.get('khop-lich') === '1';
  useEffect(() => {
    if (!matchSchedule) return undefined;
    let active = true;
    const apply = (slots) =>
      active &&
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('khop-lich');
          if (slots?.length) next.set('lich', encodeSlots(slots.map((x) => ({ ...x, end: x.end === '23:59' ? '24:00' : x.end }))));
          return next;
        },
        { replace: true },
      );
    if (isStudent) getAvailability().then((a) => apply(a.slots)).catch(() => apply([]));
    else apply([]);
    return () => {
      active = false;
    };
  }, [matchSchedule, isStudent, setSearchParams]);

  // Thanh tìm kiếm: chỉ áp dụng khi bấm Tìm
  const [keyword, setKeyword] = useState(filters.q);
  const [area, setArea] = useState({ province: filters.province, ward: filters.ward });
  useEffect(() => {
    setKeyword(filters.q);
    setArea({ province: filters.province, ward: filters.ward });
  }, [filters.q, filters.province, filters.ward]);

  // Đổi bộ lọc → ghi URL (mục lịch sử mới để Back khôi phục), về trang 1
  const update = (next) => setSearchParams(toSearchParams({ ...next, page: 1 }));

  const apiParams = toApiParams(filters, PAGE_SIZE);
  const results = useFetch(() => searchJobs(apiParams), [JSON.stringify(apiParams)]);

  // Bộ lọc trên điện thoại: sửa bản nháp, bấm Áp dụng mới ghi URL
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState(filters);
  const draftRef = useRef(filters);
  const changeDraft = (next) => {
    draftRef.current = next;
    setDraft(next);
  };
  const openSheet = () => {
    changeDraft(filters);
    setSheetOpen(true);
  };

  // Tên hiển thị cho chip
  const industries = useCatalog('industries');
  const skills = useCatalog('skills');
  const provinces = useCatalog('locations');
  const wards = useCatalog('locations', { parentId: filters.province ?? '' }, Boolean(filters.province));
  const nameOf = (list, id) => list.items.find((x) => x.id === id)?.name ?? `#${id}`;

  const chips = [];
  if (filters.q) chips.push({ key: 'q', label: t.chips.q(filters.q) });
  if (filters.province) {
    chips.push({
      key: 'location',
      label: [filters.ward ? nameOf(wards, filters.ward) : null, nameOf(provinces, filters.province)].filter(Boolean).join(', '),
    });
  }
  filters.industries.forEach((id) => chips.push({ key: `industry:${id}`, label: nameOf(industries, id) }));
  if (filters.salaryUnit) {
    const text =
      filters.salaryFrom || filters.salaryTo
        ? formatSalary(filters.salaryFrom, filters.salaryTo, filters.salaryUnit)
        : `/${vi.job.salaryUnits[filters.salaryUnit]}`;
    chips.push({ key: 'salary', label: t.chips.salary(text) });
  }
  filters.slots.forEach((code) => chips.push({ key: `slot:${code}`, label: t.slotChips[code] }));
  if (filters.calendar.length) chips.push({ key: 'calendar', label: t.chips.calendar(filters.calendar.length) });
  filters.skills.forEach((id) => chips.push({ key: `skill:${id}`, label: nameOf(skills, id) }));
  if (filters.deadline) chips.push({ key: 'deadline', label: t.chips.deadline });
  if (filters.verified) chips.push({ key: 'verified', label: t.chips.verified });

  const removeChip = (key) => {
    const [kind, raw] = key.split(':');
    const id = Number(raw);
    if (kind === 'industry') update({ ...filters, industries: filters.industries.filter((x) => x !== id) });
    else if (kind === 'skill') update({ ...filters, skills: filters.skills.filter((x) => x !== id) });
    else if (kind === 'slot') update({ ...filters, slots: filters.slots.filter((x) => x !== raw) });
    else if (kind === 'calendar') update({ ...filters, calendar: [] });
    else update(withoutGroup(filters, kind));
  };

  // Điện thoại: nút "Xem thêm" của Pagination tăng ?trang= → nối kết quả trang sau vào danh sách đang xem
  const listKey = JSON.stringify({ ...apiParams, page: 0 });
  const [shown, setShown] = useState({ key: null, page: 0, items: [] });
  useEffect(() => {
    const data = results.data;
    if (!data) return;
    setShown((prev) =>
      !isDesktop && prev.key === listKey && data.page === prev.page + 1
        ? { key: listKey, page: data.page, items: [...prev.items, ...data.items.filter((x) => !prev.items.some((y) => y.id === x.id))] }
        : { key: listKey, page: data.page, items: data.items },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results.data]);

  const count = panelFilterCount(filters);
  const total = results.data?.total ?? 0;
  const items = !isDesktop && shown.key === listKey ? shown.items : results.data?.items ?? [];
  const totalPages = Math.ceil(total / PAGE_SIZE);

  // ?trang= vượt quá trang cuối → về trang cuối (so data.page để không dùng nhầm kết quả của lần tải trước)
  const outOfRange = !results.loading && results.data?.page === filters.page && total > 0 && filters.page > totalPages;
  useEffect(() => {
    if (outOfRange) setSearchParams(toSearchParams({ ...filters, page: totalPages }), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outOfRange]);

  let body;
  if (results.error && !results.data) {
    body = (
      <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
        <span className="me-auto">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={results.reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  } else if (!results.data || (total > 0 && !items.length)) {
    body = (
      <div className="row row-cols-1 row-cols-md-2 g-3">
        {[1, 2, 3, 4].map((n) => (
          <div className="col" key={n}>
            <JobCard.Skeleton />
          </div>
        ))}
      </div>
    );
  } else if (!items.length) {
    body = (
      <EmptyState
        icon="bi-search"
        title={t.emptyTitle}
        description={activeGroups(filters).length ? t.emptyText : t.emptyNoFilter}
        action={<DropSuggestions filters={filters} onDrop={(group) => update(withoutGroup(filters, group))} />}
      />
    );
  } else {
    body = (
      <>
        <div className={`row row-cols-1 row-cols-md-2 g-3 ${results.loading ? 'opacity-75' : ''}`} aria-busy={results.loading}>
          {items.map((job) => (
            <div className="col" key={job.id}>
              <ConnectedJobCard job={job} />
            </div>
          ))}
        </div>
        {totalPages > 1 && (
          <div className="mt-4">
            <Pagination totalPages={totalPages} loading={results.loading} />
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <section className="bg-body-tertiary border-bottom">
        <div className="app-container py-4">
          <h1 className="h3 fw-bold mb-3">{t.title}</h1>
          <form
            role="search"
            className="row g-2 align-items-end"
            onSubmit={(e) => {
              e.preventDefault();
              update({ ...filters, q: keyword.trim(), province: area.province, ward: area.ward, sort: keyword.trim() ? filters.sort : 'moi' });
            }}
          >
            <div className="col-lg-5">
              <label htmlFor={keywordId} className="form-label small fw-medium">
                {t.keyword}
              </label>
              <div className="input-group">
                <span className="input-group-text" aria-hidden="true">
                  <i className="bi bi-search" />
                </span>
                <input
                  id={keywordId}
                  type="search"
                  className="form-control"
                  placeholder={t.keywordPlaceholder}
                  value={keyword}
                  maxLength={100}
                  onChange={(e) => setKeyword(e.target.value)}
                />
              </div>
            </div>
            <div className="col-lg-5">
              <AreaSelect province={area.province} ward={area.ward} onChange={setArea} />
            </div>
            <div className="col-lg-2 d-grid">
              <button type="submit" className="btn btn-primary">
                {t.submit}
              </button>
            </div>
          </form>
        </div>
      </section>

      <div className="app-container py-4">
        <div className="row g-4">
          {isDesktop && (
            <aside className="col-lg-3" aria-label={t.filters}>
              <div className="d-flex align-items-center mb-3">
                <h2 className="h5 fw-bold mb-0 me-auto">{t.filters}</h2>
                {count > 0 && (
                  <button type="button" className="btn btn-link btn-sm px-0" onClick={() => update(clearPanelFilters(filters))}>
                    {t.clear}
                  </button>
                )}
              </div>
              <JobFilters value={filters} onChange={update} />
            </aside>
          )}

          <section className={isDesktop ? 'col-lg-9' : 'col-12'} aria-label={t.resultsLabel}>
            <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
              {!isDesktop && (
                <button type="button" className="btn btn-outline-primary" onClick={openSheet}>
                  <i className="bi bi-funnel me-1" aria-hidden="true" />
                  {t.filtersButton(count)}
                </button>
              )}
              <p className="mb-0 fw-semibold me-auto" aria-live="polite">
                {results.data ? t.found(total) : vi.common.loading}
              </p>
              <label htmlFor={sortId} className="small text-body-secondary mb-0">
                {t.sort}
              </label>
              <select
                id={sortId}
                className="form-select form-select-sm w-auto"
                value={filters.q ? filters.sort : 'moi'}
                onChange={(e) => update({ ...filters, sort: e.target.value })}
              >
                <option value="moi">{t.sortNewest}</option>
                {filters.q && <option value="phu-hop">{t.sortRelevance}</option>}
              </select>
            </div>

            <div className="mb-3">
              <FilterChips filters={chips} onRemove={removeChip} onClearAll={() => update({ ...EMPTY_FILTERS })} />
            </div>

            {results.error && results.data && (
              <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
                <span className="me-auto">{t.loadError}</span>
                <button type="button" className="btn btn-sm btn-outline-danger" onClick={results.reload}>
                  {vi.common.retry}
                </button>
              </div>
            )}
            {body}
          </section>
        </div>
      </div>

      {!isDesktop && (
        <FiltersOffcanvas
          open={sheetOpen}
          count={panelFilterCount(draft)}
          onClose={() => setSheetOpen(false)}
          onClear={() => changeDraft(clearPanelFilters(draftRef.current))}
          onApply={() => {
            setSheetOpen(false);
            update(draftRef.current);
          }}
        >
          <JobFilters value={draft} onChange={changeDraft} />
        </FiltersOffcanvas>
      )}
    </>
  );
}
