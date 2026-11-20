import { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { bulkUnsaveJobs, listSavedJobs, saveJob, unsaveJob } from '../../api/studentApi';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import EmptyState from '../../components/common/EmptyState';
import JobCard from '../../components/common/JobCard';
import PageHeader from '../../components/common/PageHeader';
import Pagination from '../../components/common/Pagination';
import useDebounce from '../../hooks/useDebounce';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useStudent from '../../hooks/useStudent';
import useToast from '../../hooks/useToast';
import useTooltip from '../../hooks/useTooltip';
import vi from '../../i18n/vi';
import { formatDateTime, timeAgo } from '../../utils/format';
import './Student.css';

const t = vi.savedJobs;
const FILTERS = ['all', 'open', 'expiring', 'closed'];
const PAGE_SIZE = 12;

/** Nút "Ứng tuyển" bị vô hiệu kèm tooltip lý do (bọc span vì nút disabled không nhận hover/focus) */
function DisabledApply({ reason }) {
  const ref = useTooltip(reason);
  return (
    <span ref={ref} tabIndex={0} className="d-inline-block" aria-label={`${t.apply}: ${reason}`}>
      <button type="button" className="btn btn-sm btn-secondary" disabled style={{ pointerEvents: 'none' }}>
        {t.apply}
      </button>
    </span>
  );
}

function CardFooter({ row, onUnsave, selecting, selected, onSelect }) {
  const { job, jobState } = row;
  let action;
  if (jobState !== 'open') action = <DisabledApply reason={t.cannotApply[jobState]} />;
  else if (row.applied) {
    action = (
      <Link to={`/sinh-vien/don-ung-tuyen/${row.applicationId}`} className="btn btn-sm btn-outline-primary">
        {t.viewApplication}
      </Link>
    );
  } else {
    action = (
      <Link to={`/viec-lam/${job.slug}-${job.id}/ung-tuyen`} className="btn btn-sm btn-primary">
        {t.apply}
      </Link>
    );
  }
  return (
    <div className="d-flex flex-wrap align-items-center gap-2 pt-2 border-top">
      <span className="small text-body-secondary me-auto" title={formatDateTime(row.savedAt)}>
        {t.savedAgo(timeAgo(row.savedAt))}
      </span>
      {action}
      {!selecting && (
        <button type="button" className="btn btn-sm btn-link text-danger px-1" onClick={() => onUnsave(row)} aria-label={`${vi.saveJob.unsave}: ${job.title}`}>
          <i className="bi bi-heart-fill" aria-hidden="true" />
        </button>
      )}
      {selecting && (
        <input
          className="form-check-input m-0"
          type="checkbox"
          checked={selected}
          onChange={() => onSelect(job.id)}
          aria-label={t.selectJob(job.title)}
        />
      )}
    </div>
  );
}

/** Tin bị ẩn: chỉ tiêu đề + NTD, không mở chi tiết */
function HiddenCard({ row, footer }) {
  return (
    <article className="card h-100 saved-card-dim">
      <div className="card-body d-flex flex-column gap-2">
        <span className="badge rounded-pill badge-soft badge-soft-danger align-self-start">
          <i className="bi bi-eye-slash" aria-hidden="true" />
          {t.states.hidden}
        </span>
        <h3 className="h6 fw-semibold mb-0">{row.job.title}</h3>
        <div className="small text-body-secondary">{row.job.employerName}</div>
        <p className="small text-body-secondary mb-0">{t.hiddenNote}</p>
        <div className="mt-auto">{footer}</div>
      </div>
    </article>
  );
}

/** Việc đã lưu: /sinh-vien/viec-da-luu */
export default function SavedJobsPage() {
  useDocumentTitle(t.titlePlain);
  const toast = useToast();
  const searchId = useId();
  const sortId = useId();
  const { setSaved, refreshOverview } = useStudent();
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = FILTERS.includes(searchParams.get('loc')) ? searchParams.get('loc') : 'all';
  const sort = searchParams.get('sap-xep') === 'han-nop' ? 'deadline' : 'saved';
  const q = searchParams.get('q') ?? '';
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);

  const [searchInput, setSearchInput] = useState(q);
  const debounced = useDebounce(searchInput.trim(), 300);
  useEffect(() => setSearchInput(q), [q]);
  useEffect(() => {
    if (debounced === q) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (debounced) next.set('q', debounced);
        else next.delete('q');
        next.delete('trang');
        return next;
      },
      { replace: true },
    );
  }, [debounced, q, setSearchParams]);

  const setParam = (key, value) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete('trang');
      return next;
    });

  const list = useFetch(() => listSavedJobs({ q, filter, sort, page, pageSize: PAGE_SIZE }), [q, filter, sort, page]);
  const data = list.data;
  const [removedIds, setRemovedIds] = useState([]);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState([]);
  const [confirm, setConfirm] = useState(null); // 'selected' | 'closed'

  const rows = (data?.items ?? []).filter((r) => !removedIds.includes(r.job.id));
  const totalAll = Math.max(0, (data?.totalAll ?? data?.total ?? 0) - removedIds.length);

  /** Bỏ lưu một tin: ẩn ngay + Toast "Hoàn tác" */
  const unsave = async (row) => {
    const id = row.job.id;
    setRemovedIds((ids) => [...ids, id]);
    setSaved(id, false);
    try {
      await unsaveJob(id);
      refreshOverview();
      toast.success(t.removed, {
        action: {
          label: vi.common.undo,
          onClick: async () => {
            try {
              await saveJob(id);
              setSaved(id, true);
              setRemovedIds((ids) => ids.filter((x) => x !== id));
              refreshOverview();
            } catch {
              toast.error(vi.saveJob.failed);
            }
          },
        },
      });
    } catch {
      setRemovedIds((ids) => ids.filter((x) => x !== id));
      setSaved(id, true);
      toast.error(vi.saveJob.failed);
    }
  };

  const bulkRemove = async () => {
    const payload = confirm === 'closed' ? { filter: 'closed' } : { jobIds: selected };
    try {
      const result = await bulkUnsaveJobs(payload);
      const ids = confirm === 'closed' ? rows.filter((r) => r.jobState !== 'open').map((r) => r.job.id) : selected;
      ids.forEach((id) => setSaved(id, false));
      toast.success(t.removedMany(result?.removed ?? ids.length));
      setSelected([]);
      setSelecting(false);
      setConfirm(null);
      setRemovedIds([]);
      list.reload();
      refreshOverview();
    } catch (err) {
      setConfirm(null);
      toast.error(err?.message || vi.saveJob.failed);
    }
  };

  const toggleSelect = (id) => setSelected((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const filtered = Boolean(q) || filter !== 'all';
  const totalPages = Math.ceil((data?.total ?? 0) / PAGE_SIZE);

  let body;
  if (list.error && !data) {
    body = (
      <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
        <span className="me-auto">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={list.reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  } else if (!data) {
    body = (
      <div className="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-3">
        {[0, 1, 2].map((i) => (
          <div className="col" key={i}>
            <JobCard.Skeleton />
          </div>
        ))}
      </div>
    );
  } else if (!rows.length) {
    body = filtered ? (
      <EmptyState icon="bi-search" title={t.emptyFilteredTitle} description={t.emptyFilteredText} />
    ) : (
      <EmptyState
        icon="bi-heart"
        title={t.emptyTitle}
        description={t.emptyText}
        action={
          <Link to="/viec-lam" className="btn btn-primary">
            {t.findJobs}
          </Link>
        }
      />
    );
  } else {
    body = (
      <div className={`row row-cols-1 row-cols-md-2 row-cols-xl-3 g-3 ${list.loading ? 'opacity-75' : ''}`}>
        {rows.map((row) => {
          const footer = (
            <CardFooter row={row} onUnsave={unsave} selecting={selecting} selected={selected.includes(row.job.id)} onSelect={toggleSelect} />
          );
          return (
            <div className="col" key={row.job.id}>
              {row.jobState === 'hidden' ? (
                <HiddenCard row={row} footer={footer} />
              ) : (
                <JobCard
                  job={{ ...row.job, status: row.jobState === 'expired' ? row.job.status : row.jobState }}
                  applied={row.applied}
                  footer={footer}
                />
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className={selecting ? 'student-sticky-bar-page' : ''}>
      <PageHeader
        title={data ? t.title(totalAll) : t.titlePlain}
        actions={
          rows.length > 0 && (
            <button
              type="button"
              className={`btn ${selecting ? 'btn-secondary' : 'btn-outline-secondary'}`}
              onClick={() => {
                setSelecting((s) => !s);
                setSelected([]);
              }}
            >
              <i className={`bi ${selecting ? 'bi-x-lg' : 'bi-check2-square'} me-1`} aria-hidden="true" />
              {selecting ? t.cancelSelect : t.select}
            </button>
          )
        }
      />

      {data?.expiringCount > 0 && filter !== 'expiring' && (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2" role="status">
          <i className="bi bi-hourglass-split" aria-hidden="true" />
          <span className="me-auto">{t.expiringBanner(data.expiringCount)}</span>
          <button type="button" className="btn btn-sm btn-warning" onClick={() => setParam('loc', 'expiring')}>
            {t.view}
          </button>
        </div>
      )}

      <div className="row g-2 mb-2">
        <div className="col-md-6">
          <label htmlFor={searchId} className="visually-hidden">
            {t.search}
          </label>
          <div className="input-group">
            <span className="input-group-text" aria-hidden="true">
              <i className="bi bi-search" />
            </span>
            <input id={searchId} type="search" className="form-control" placeholder={t.search} value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          </div>
        </div>
        <div className="col-md-3 ms-md-auto">
          <label htmlFor={sortId} className="visually-hidden">
            {t.sort}
          </label>
          <select id={sortId} className="form-select" value={sort} onChange={(e) => setParam('sap-xep', e.target.value === 'deadline' ? 'han-nop' : '')}>
            <option value="saved">{t.sortSaved}</option>
            <option value="deadline">{t.sortDeadline}</option>
          </select>
        </div>
      </div>
      <ul className="nav nav-pills flex-nowrap overflow-auto gap-1 mb-3 pb-1" aria-label={t.filterLabel}>
        {FILTERS.map((key) => (
          <li className="nav-item" key={key}>
            <button
              type="button"
              className={`nav-link text-nowrap ${filter === key ? 'active' : ''}`}
              aria-current={filter === key ? 'true' : undefined}
              onClick={() => setParam('loc', key === 'all' ? '' : key)}
            >
              {t.filters[key]}
            </button>
          </li>
        ))}
      </ul>

      {body}

      {rows.length > 0 && totalPages > 1 && (
        <div className="mt-3">
          <Pagination totalPages={totalPages} loading={list.loading} />
        </div>
      )}

      {selecting && (
        <div className="student-sticky-bar">
          <div className="app-container d-flex flex-wrap align-items-center gap-2">
            {data?.closedCount > 0 && (
              <button type="button" className="btn btn-link text-danger me-auto px-0" onClick={() => setConfirm('closed')}>
                {t.removeClosed}
              </button>
            )}
            <button type="button" className="btn btn-danger ms-auto" disabled={!selected.length} onClick={() => setConfirm('selected')}>
              <i className="bi bi-heartbreak me-1" aria-hidden="true" />
              {t.removeSelected(selected.length)}
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        show={Boolean(confirm)}
        tone="danger"
        title={confirm === 'closed' ? t.removeClosedTitle(data?.closedCount ?? 0) : t.removeSelectedTitle(selected.length)}
        description={t.removeClosedText}
        confirmLabel={vi.saveJob.unsave}
        onConfirm={bulkRemove}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
