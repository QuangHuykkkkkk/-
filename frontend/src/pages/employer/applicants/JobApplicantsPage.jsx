import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { bulkTransitionApplications, listJobApplications } from '../../../api/employerApplicationsApi';
import EmptyState from '../../../components/common/EmptyState';
import PageHeader from '../../../components/common/PageHeader';
import Pagination from '../../../components/common/Pagination';
import StatusBadge from '../../../components/common/StatusBadge';
import useSearchInput from '../../../hooks/useSearchInput';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import useMediaQuery from '../../../hooks/useMediaQuery';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { disposeOverlay, Offcanvas } from '../../../utils/bootstrap';
import { formatDate, formatDateTime } from '../../../utils/format';
import { newIdempotencyKey } from '../../../utils/studentProfile';
import ApplicantActions from './ApplicantActions';
import ApplicantCard, { ApplicantAvatar, ApplicantFlags, ScheduleMatch, SkillChips } from './ApplicantCard';
import ApplicantFilters from './ApplicantFilters';
import { activeFilterCount, BOARD_GROUPS, GROUPS, parseApplicantParams, toApplicantApi, toApplicantParams } from './applicantsQuery';
import RejectDialog from './RejectDialog';
import useInterviewManager from '../interviews/useInterviewManager';
import useApplicantTransitions from './useApplicantTransitions';
import './Applicants.css';

const t = vi.applicants;
const TABLE_PAGE_SIZE = 20;
const CLEARED = { groups: [], skills: [], school: '', areas: [], slots: [], from: '', to: '', minScore: null, unseen: false, page: 1 };

/** Offcanvas bộ lọc (≥ 992px trượt từ phải, nhỏ hơn thì toàn màn hình từ dưới): sửa bản nháp, "Áp dụng" mới ghi URL */
function FiltersSheet({ open, title, onClose, onApply, onClear, side, children }) {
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
    <div ref={ref} className={`offcanvas applicant-filters-sheet ${side ? 'offcanvas-end' : 'offcanvas-bottom'}`} tabIndex={-1} aria-labelledby={titleId}>
      <div className="offcanvas-header border-bottom">
        <h2 id={titleId} className="offcanvas-title h5 mb-0">
          {title}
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

/** Ứng viên theo tin: /ntd/tin/:id/ung-vien */
export default function JobApplicantsPage() {
  const { id: jobId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const searchId = useId();
  const sortId = useId();
  const isDesktop = useMediaQuery('(min-width: 992px)');
  const [searchParams, setSearchParams] = useSearchParams();
  const qs = searchParams.toString();
  const filters = useMemo(() => parseApplicantParams(new URLSearchParams(qs)), [qs]);
  const view = filters.view ?? 'board';
  const update = (next) => setSearchParams(toApplicantParams(next));

  // Ô tìm theo tên: debounce 300ms
  const [searchInput, setSearchInput] = useSearchInput(filters.q, (value) =>
    setSearchParams(toApplicantParams({ ...filters, q: value, page: 1 }), { replace: true }),
  );

  const apiParams = toApplicantApi(filters);
  const apiKey = JSON.stringify(apiParams);
  const isTable = view === 'table';
  const list = useFetch(
    () => listJobApplications(jobId, { ...apiParams, page: isTable ? filters.page : 1, pageSize: isTable ? TABLE_PAGE_SIZE : 200 }),
    [jobId, apiKey, isTable, filters.page],
  );
  const data = list.data;
  useDocumentTitle(data ? t.pageTitle(data.job.title) : t.title);

  /** Bộ lọc đang xem → chuyển sang chi tiết để "Ứng viên trước / tiếp" theo đúng danh sách */
  const listQuery = toApplicantParams({ ...filters, page: 1 }).toString();
  const detailState = { listQuery, jobId: Number(jobId) };
  const detailPath = (id) => `/ntd/ung-vien/${id}`;

  const transitions = useApplicantTransitions({ onChanged: () => list.reload(), onStale: () => list.reload() });
  const interviews = useInterviewManager({ onChanged: () => list.reload() });
  const offerPage = (item) => navigate(`/ntd/ung-vien/${item.id}/de-nghi`);
  const detailPage = (item) => navigate(`/ntd/ung-vien/${item.id}`, { state: detailState });
  const handlers = {
    review: transitions.review,
    reject: transitions.reject,
    schedule_interview: (item) => interviews.schedule(item.id),
    send_offer: offerPage,
    revise_offer: offerPage,
    view_offer: detailPage,
    revoke_offer: detailPage,
  };

  // Bộ lọc trên điện thoại
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState(filters);
  const draftRef = useRef(filters);
  const changeDraft = (next) => {
    draftRef.current = next;
    setDraft(next);
  };

  // Bảng cột trên điện thoại: chọn một nhóm
  const [mobileGroup, setMobileGroup] = useState(null); // null = nhóm đầu tiên có ứng viên
  const [showClosed, setShowClosed] = useState(false);
  const boardRef = useRef(null);
  // Màn hình hẹp: cột vừa mở nằm ngoài mép phải → cuộn bảng tới đó
  useEffect(() => {
    if (showClosed && boardRef.current) boardRef.current.scrollLeft = boardRef.current.scrollWidth;
  }, [showClosed]);

  // Chọn nhiều (bảng dòng)
  const [selected, setSelected] = useState([]);
  const [bulkReject, setBulkReject] = useState(null); // { key }
  const [bulkBusy, setBulkBusy] = useState(false);
  useEffect(() => setSelected([]), [apiKey, view, filters.page]);

  const runBulk = async (to, extra = {}, key = newIdempotencyKey()) => {
    setBulkBusy(true);
    try {
      const result = await bulkTransitionApplications({ ids: selected, to, ...extra }, key);
      if (result.skipped?.length) toast.info(result.message);
      else toast.success(result.message);
      setSelected([]);
      list.reload();
    } catch (err) {
      toast.error(err?.message || vi.student.saveFailed);
    } finally {
      setBulkBusy(false);
      setBulkReject(null);
    }
  };

  const items = data?.items ?? [];
  const counts = data?.counts ?? {};
  const filteredCount = activeFilterCount(filters);
  const totalPages = Math.ceil((data?.total ?? 0) / TABLE_PAGE_SIZE);
  const byGroup = (g) => items.filter((i) => i.group === g);
  const shownGroup = mobileGroup ?? GROUPS.find((g) => byGroup(g).length > 0) ?? 'applied';

  const header = (
    <PageHeader
      title={data ? data.job.title : t.title}
      subtitle={
        data && (
          <span className="d-flex flex-wrap align-items-center gap-2">
            <StatusBadge domain="job" status={data.job.status} audience="employer" />
            <span>{t.headcount(data.job.headcount, data.job.hiredCount)}</span>
          </span>
        )
      }
      breadcrumbs={[
        { label: t.backToJobs, to: '/ntd/tin' },
        ...(data ? [{ label: data.job.title, to: `/ntd/tin/${jobId}/sua` }] : []),
        { label: t.title },
      ]}
    />
  );

  if (list.error && !data) {
    return (
      <>
        {header}
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <span className="me-auto">{list.error.status === 404 ? list.error.message : t.loadError}</span>
          {list.error.status !== 404 && (
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={list.reload}>
              {vi.common.retry}
            </button>
          )}
        </div>
      </>
    );
  }

  const stats = (
    <div className="row row-cols-3 row-cols-md-6 g-2 mb-3" role="group" aria-label={t.statsLabel}>
      {GROUPS.map((g) => {
        const active = filters.groups.length === 1 && filters.groups[0] === g;
        return (
          <div className="col" key={g}>
            <button
              type="button"
              className={`btn w-100 applicant-stat ${active ? 'btn-primary' : 'btn-outline-secondary'}`}
              aria-pressed={active}
              onClick={() => update({ ...filters, groups: active ? [] : [g], page: 1 })}
            >
              <span className="d-block fs-4 fw-bold lh-1">{data ? counts[g] ?? 0 : '–'}</span>
              <span className="d-block small">{t.groups[g]}</span>
            </button>
          </div>
        );
      })}
    </div>
  );

  const cardFor = (item) => (
    <ApplicantCard key={item.id} item={item} to={detailPath(item.id)} state={detailState} handlers={handlers} busy={transitions.busyId === item.id} />
  );

  let body;
  if (!data) {
    body = (
      <div className="row g-3 placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        {[0, 1, 2].map((i) => (
          <div className="col-md-4" key={i}>
            <span className="placeholder w-100 rounded d-block mb-2" style={{ height: 160 }} />
            <span className="placeholder w-100 rounded d-block" style={{ height: 160 }} />
          </div>
        ))}
      </div>
    );
  } else if (!data.total && !filteredCount && !filters.q) {
    body = <EmptyState icon="bi-people" title={t.emptyTitle} description={t.emptyText} />;
  } else if (!items.length) {
    body = (
      <EmptyState
        icon="bi-funnel"
        title={t.emptyFilteredTitle}
        description={t.emptyFilteredText}
        action={
          <button type="button" className="btn btn-outline-secondary" onClick={() => update({ ...filters, ...CLEARED, q: '' })}>
            {t.clear}
          </button>
        }
      />
    );
  } else if (!isTable && isDesktop) {
    body = (
      <div ref={boardRef} className={`applicant-board ${list.loading ? 'opacity-75' : ''}`}>
        {BOARD_GROUPS.map((g) => (
          <section key={g} className="applicant-column" aria-labelledby={`col-${g}`}>
            <h2 id={`col-${g}`} className="applicant-column-title">
              {t.columns[g]} <span className="badge rounded-pill text-bg-light border">{byGroup(g).length}</span>
            </h2>
            <div className="applicant-column-body">
              {byGroup(g).length ? byGroup(g).map(cardFor) : <p className="small text-body-secondary text-center my-3">{t.columnEmpty}</p>}
            </div>
          </section>
        ))}
        {showClosed ? (
          <section className="applicant-column" aria-labelledby="col-closed">
            <h2 id="col-closed" className="applicant-column-title d-flex align-items-center">
              <span className="me-auto">
                {t.columns.closed} <span className="badge rounded-pill text-bg-light border">{byGroup('closed').length}</span>
              </span>
              <button type="button" className="btn btn-sm btn-link p-0" onClick={() => setShowClosed(false)} aria-expanded="true">
                {t.hideClosed}
              </button>
            </h2>
            <div className="applicant-column-body">
              {byGroup('closed').length ? byGroup('closed').map(cardFor) : <p className="small text-body-secondary text-center my-3">{t.columnEmpty}</p>}
            </div>
          </section>
        ) : (
          <button type="button" className="applicant-column-collapsed" onClick={() => setShowClosed(true)} aria-expanded="false">
            <i className="bi bi-chevron-left" aria-hidden="true" />
            <span>{t.showClosed(byGroup('closed').length)}</span>
          </button>
        )}
      </div>
    );
  } else if (!isTable) {
    body = (
      <>
        <ul className="nav nav-pills flex-nowrap overflow-auto gap-1 mb-3 pb-1" aria-label={t.statsLabel}>
          {GROUPS.map((g) => (
            <li className="nav-item" key={g}>
              <button
                type="button"
                className={`nav-link text-nowrap ${shownGroup === g ? 'active' : ''}`}
                aria-current={shownGroup === g ? 'true' : undefined}
                onClick={() => setMobileGroup(g)}
              >
                {t.columns[g]} <span className={`badge rounded-pill ms-1 ${shownGroup === g ? 'text-bg-light' : 'text-bg-secondary'}`}>{byGroup(g).length}</span>
              </button>
            </li>
          ))}
        </ul>
        <h2 className="visually-hidden">{t.columns[shownGroup]}</h2>
        <div className="d-grid gap-2">{byGroup(shownGroup).length ? byGroup(shownGroup).map(cardFor) : <EmptyState icon="bi-inbox" title={t.columnEmpty} />}</div>
      </>
    );
  } else {
    const allChecked = items.length > 0 && items.every((i) => selected.includes(i.id));
    body = (
      <>
        <div className={`table-responsive card ${list.loading ? 'opacity-75' : ''}`}>
          <table className="table table-hover align-middle mb-0 applicant-table">
            <thead>
              <tr>
                <th scope="col" style={{ width: 36 }}>
                  <input
                    className="form-check-input"
                    type="checkbox"
                    aria-label={t.table.selectAll}
                    checked={allChecked}
                    onChange={() => setSelected(allChecked ? [] : items.map((i) => i.id))}
                  />
                </th>
                <th scope="col">{t.table.candidate}</th>
                <th scope="col">{t.table.skills}</th>
                <th scope="col">{t.table.schedule}</th>
                <th scope="col" className="text-center">
                  {t.table.score}
                </th>
                <th scope="col">{t.table.applied}</th>
                <th scope="col">{t.table.status}</th>
                <th scope="col">{t.table.actions}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <input
                      className="form-check-input"
                      type="checkbox"
                      aria-label={t.table.selectOne(item.student.name)}
                      checked={selected.includes(item.id)}
                      onChange={() => setSelected((s) => (s.includes(item.id) ? s.filter((x) => x !== item.id) : [...s, item.id]))}
                    />
                  </td>
                  <td>
                    <div className="d-flex align-items-center gap-2">
                      <ApplicantAvatar url={item.student.avatarUrl} name={item.student.name} size={32} />
                      <div>
                        <Link to={detailPath(item.id)} state={detailState} className="fw-semibold text-decoration-none applicant-name">
                          {item.student.name}
                        </Link>
                        <div className="small text-body-secondary applicant-school" title={[item.student.school, item.student.major].filter(Boolean).join(' – ')}>
                          {[item.student.school, item.student.major].filter(Boolean).join(' – ')}
                        </div>
                        <div className="d-flex gap-2 align-items-center">
                          <ApplicantFlags item={item} />
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <SkillChips matched={item.matchedSkills} other={[]} />
                  </td>
                  <td style={{ minWidth: 110 }}>
                    <ScheduleMatch overlap={item.scheduleOverlap} />
                  </td>
                  <td className="text-center fw-bold">{item.matchScore ?? t.scoreNone}</td>
                  <td className="small" title={formatDateTime(item.appliedAt)}>
                    {formatDate(item.appliedAt)}
                  </td>
                  <td>
                    <StatusBadge domain="application" status={item.status} audience="employer" />
                  </td>
                  <td className="applicant-row-actions">
                    <ApplicantActions
                      application={item}
                      compact
                      busy={transitions.busyId === item.id}
                      handlers={{
                        review: () => transitions.review(item, item.student.name),
                        reject: () => transitions.reject(item, item.student.name),
                        schedule_interview: () => interviews.schedule(item.id),
                        send_offer: () => offerPage(item),
                        revise_offer: () => offerPage(item),
                        view_offer: () => detailPage(item),
                        revoke_offer: () => detailPage(item),
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="mt-3">
            <Pagination totalPages={totalPages} loading={list.loading} />
          </div>
        )}
      </>
    );
  }

  return (
    <div className={isTable && selected.length ? 'applicants-page has-bulk-bar' : 'applicants-page'}>
      {header}
      {stats}

      <div className="alert alert-light border small d-flex gap-2 py-2" role="note">
        <i className="bi bi-info-circle text-primary" aria-hidden="true" />
        <span>{data?.scoreNote ?? t.scoreNote}</span>
      </div>

      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <div className="btn-group" role="group" aria-label={t.viewLabel}>
          {[
            ['board', t.viewBoard, 'bi-kanban'],
            ['table', t.viewTable, 'bi-table'],
          ].map(([key, label, icon]) => (
            <button
              key={key}
              type="button"
              className={`btn btn-sm ${view === key ? 'btn-primary' : 'btn-outline-primary'}`}
              aria-pressed={view === key}
              onClick={() => update({ ...filters, view: key, page: 1 })}
            >
              <i className={`bi ${icon} me-1`} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`btn btn-sm ${filteredCount ? 'btn-primary' : 'btn-outline-primary'}`}
          aria-expanded={sheetOpen}
          onClick={() => {
            changeDraft(filters);
            setSheetOpen(true);
          }}
        >
          <i className="bi bi-funnel me-1" aria-hidden="true" />
          {t.filtersButton(filteredCount)}
        </button>
        {filteredCount > 0 && (
          <button type="button" className="btn btn-sm btn-link" onClick={() => update({ ...filters, ...CLEARED })}>
            {t.clear}
          </button>
        )}
        <div className="flex-grow-1" style={{ minWidth: 180, maxWidth: 320 }}>
          <label htmlFor={searchId} className="visually-hidden">
            {t.search}
          </label>
          <input id={searchId} type="search" className="form-control form-control-sm" placeholder={t.search} value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        </div>
        <div className="ms-auto d-flex align-items-center gap-2">
          <label htmlFor={sortId} className="small text-body-secondary mb-0">
            {t.sort}
          </label>
          <select id={sortId} className="form-select form-select-sm w-auto" value={filters.sort} onChange={(e) => update({ ...filters, sort: e.target.value, page: 1 })}>
            {Object.entries(t.sorts).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {body}

      {isTable && selected.length > 0 && (
        <div className="student-sticky-bar applicant-bulk-bar" role="region" aria-label={t.bulkSelected(selected.length)}>
          <div className="app-container d-flex flex-wrap align-items-center gap-2">
            <span className="fw-semibold me-auto">{t.bulkSelected(selected.length)}</span>
            <button type="button" className="btn btn-outline-primary" onClick={() => runBulk('reviewing')} disabled={bulkBusy}>
              {bulkBusy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
              {t.bulkReview(selected.length)}
            </button>
            <button type="button" className="btn btn-danger" onClick={() => setBulkReject({ key: newIdempotencyKey() })} disabled={bulkBusy}>
              {t.bulkReject(selected.length)}
            </button>
          </div>
        </div>
      )}

      <FiltersSheet
        open={sheetOpen}
        side={isDesktop}
        title={t.filtersButton(activeFilterCount(draft))}
        onClose={() => setSheetOpen(false)}
        onClear={() => changeDraft({ ...draftRef.current, ...CLEARED })}
        onApply={() => {
          setSheetOpen(false);
          update(draftRef.current);
        }}
      >
        <ApplicantFilters value={draft} onChange={changeDraft} />
      </FiltersSheet>

      {transitions.dialog}
      {interviews.elements}
      <RejectDialog
        show={Boolean(bulkReject)}
        count={selected.length}
        onConfirm={(payload) => runBulk('rejected', payload, bulkReject.key)}
        onCancel={() => setBulkReject(null)}
      />
    </div>
  );
}
