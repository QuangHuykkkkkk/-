import { useEffect, useId, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { getEmployerProfile } from '../../../api/employerApi';
import {
  changeJobStatus,
  deleteEmployerJob,
  duplicateEmployerJob,
  getEmployerJob,
  listEmployerJobs,
  submitEmployerJob,
  withdrawJobRevision,
} from '../../../api/employerJobsApi';
import { useCatalog } from '../../../components/catalog/catalogCache';
import AppModal from '../../../components/common/AppModal';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import EmptyState from '../../../components/common/EmptyState';
import PageHeader from '../../../components/common/PageHeader';
import Pagination from '../../../components/common/Pagination';
import StatusBadge from '../../../components/common/StatusBadge';
import JobPreviewModal from '../../../components/jobs/JobPreviewModal';
import useDebounce from '../../../hooks/useDebounce';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import useMediaQuery from '../../../hooks/useMediaQuery';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { daysUntil, formatDate, formatDateTime, timeAgo } from '../../../utils/format';
import CloseJobDialog from './CloseJobDialog';
import { JOB_GROUPS } from './jobForm';

const t = vi.jobList;
const PAGE_SIZE = 10;
const TABS = ['all', 'draft', 'pending_review', 'changes_requested', 'open', 'paused', 'closed', 'rejected', 'hidden'];

/** Thao tác theo trạng thái (thứ tự hiển thị trong menu ⋯) */
const ACTIONS_BY_STATUS = {
  draft: ['edit', 'submit', 'deleteDraft'],
  pending_review: ['view', 'withdraw'],
  changes_requested: ['viewReason', 'editResubmit'],
  rejected: ['viewReason', 'editResubmit', 'duplicate'],
  open: ['applicants', 'viewPublic', 'edit', 'pause', 'close', 'duplicate'],
  paused: ['applicants', 'reopen', 'edit', 'close', 'duplicate'],
  closed: ['applicants', 'view', 'duplicate'],
  hidden: ['viewReason', 'duplicate'],
};

const ACTION_ICONS = {
  edit: 'bi-pencil',
  editResubmit: 'bi-pencil-square',
  submit: 'bi-send',
  deleteDraft: 'bi-trash',
  view: 'bi-eye',
  withdraw: 'bi-arrow-counterclockwise',
  viewReason: 'bi-chat-left-text',
  viewPublic: 'bi-box-arrow-up-right',
  applicants: 'bi-people',
  pause: 'bi-pause-circle',
  reopen: 'bi-play-circle',
  close: 'bi-x-circle',
  duplicate: 'bi-copy',
};

const editPath = (id) => `/ntd/tin/${id}/sua`;
const publicPath = (job) => `/viec-lam/${job.slug}-${job.id}`;
const applicantsPath = (id) => `/ntd/tin/${id}/ung-vien`;
const HAS_APPLICANTS = ['open', 'paused', 'closed'];

/** Menu ⋯ của một tin */
function ActionsMenu({ job, onAction }) {
  const actions = ACTIONS_BY_STATUS[job.status] ?? [];
  return (
    <div className="dropdown">
      <button
        type="button"
        className="btn btn-sm btn-outline-secondary"
        data-bs-toggle="dropdown"
        aria-expanded="false"
        aria-label={t.actionsFor(job.title || vi.jobs.detail.untitled)}
      >
        <i className="bi bi-three-dots" aria-hidden="true" />
      </button>
      <ul className="dropdown-menu dropdown-menu-end">
        {actions.map((action) => {
          const icon = <i className={`bi ${ACTION_ICONS[action]} me-2`} aria-hidden="true" />;
          const danger = action === 'deleteDraft' || action === 'close';
          if (action === 'edit' || action === 'editResubmit') {
            return (
              <li key={action}>
                <Link className="dropdown-item" to={editPath(job.id)}>
                  {icon}
                  {t.actions[action]}
                </Link>
              </li>
            );
          }
          if (action === 'viewPublic' || action === 'applicants') {
            return (
              <li key={action}>
                <Link className="dropdown-item" to={action === 'applicants' ? applicantsPath(job.id) : publicPath(job)}>
                  {icon}
                  {t.actions[action]}
                </Link>
              </li>
            );
          }
          return (
            <li key={action}>
              <button type="button" className={`dropdown-item ${danger ? 'text-danger' : ''}`} onClick={() => onAction(action, job)}>
                {icon}
                {t.actions[action]}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Deadline({ value }) {
  if (!value) return <span className="text-body-tertiary">—</span>;
  const days = daysUntil(value);
  const soon = days !== null && days >= 0 && days < 3;
  return (
    <span className={soon ? 'text-danger fw-medium' : undefined}>
      {formatDate(value)}
      {soon && <span className="d-block small">{t.deadlineSoon}</span>}
    </span>
  );
}

function TitleCell({ job, industryName }) {
  const sub = [industryName, job.wardName].filter(Boolean).join(' · ');
  return (
    <>
      <Link to={editPath(job.id)} className="fw-medium text-decoration-none">
        {job.title || vi.jobs.detail.untitled}
      </Link>
      {sub && <div className="small text-body-secondary">{sub}</div>}
      {job.hasPendingRevision && (
        <span className="badge rounded-pill badge-soft badge-soft-info mt-1">
          <i className="bi bi-hourglass-split me-1" aria-hidden="true" />
          {t.pendingRevision}
        </span>
      )}
      {job.reason && <div className="small text-danger mt-1">{job.reason}</div>}
    </>
  );
}

function ListSkeleton() {
  return (
    <div className="card" aria-busy="true">
      <span className="visually-hidden">{vi.common.loading}</span>
      <ul className="list-group list-group-flush placeholder-glow">
        {[0, 1, 2, 3, 4].map((i) => (
          <li key={i} className="list-group-item py-3">
            <span className="placeholder col-5 d-block mb-2" />
            <span className="placeholder col-3 d-block" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Danh sách tin tuyển dụng của NTD: /ntd/tin */
export default function JobListPage() {
  useDocumentTitle(t.title);
  const navigate = useNavigate();
  const toast = useToast();
  const searchId = useId();
  const sortId = useId();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [searchParams, setSearchParams] = useSearchParams();
  const industries = useCatalog('industries');
  const profileQuery = useFetch(getEmployerProfile, []);

  const statusParam = TABS.includes(searchParams.get('trang_thai')) ? searchParams.get('trang_thai') : 'all';
  const q = searchParams.get('q') ?? '';
  const sort = searchParams.get('sap_xep') === 'han_nop' ? 'deadline' : 'updated';
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);

  const [searchInput, setSearchInput] = useState(q);
  const debouncedSearch = useDebounce(searchInput.trim(), 300);
  useEffect(() => setSearchInput(q), [q]);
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

  const setParam = (key, value) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete('trang');
      return next;
    });

  const { data, loading, error, reload } = useFetch(
    () => listEmployerJobs({ status: statusParam, q, sort, page, pageSize: PAGE_SIZE }),
    [statusParam, q, sort, page],
  );

  // Hộp thoại
  const [confirm, setConfirm] = useState(null); // { kind, job }
  const [closing, setClosing] = useState(null);
  const [reasonJob, setReasonJob] = useState(null);
  const [preview, setPreview] = useState(null);

  const industryName = (id) => industries.items.find((x) => x.id === Number(id))?.name;

  const showError = (err) => {
    if (err?.code === 'EMPLOYER_NOT_VERIFIED') toast.error(t.toasts.notVerified);
    else toast.error(err?.message || vi.jobEditor.saveFailed);
  };

  const duplicate = async (job) => {
    try {
      const created = await duplicateEmployerJob(job.id);
      reload();
      toast.success(t.toasts.duplicated, { action: { label: t.actions.edit, onClick: () => navigate(editPath(created.id)) } });
    } catch (err) {
      showError(err);
    }
  };

  const openPreview = async (job) => {
    try {
      setPreview(await getEmployerJob(job.id));
    } catch (err) {
      showError(err);
    }
  };

  const onAction = (action, job) => {
    if (action === 'duplicate') duplicate(job);
    else if (action === 'view') openPreview(job);
    else if (action === 'viewReason') setReasonJob(job);
    else if (action === 'close') setClosing(job);
    else setConfirm({ kind: action, job });
  };

  const runConfirm = async () => {
    const { kind, job } = confirm;
    try {
      if (kind === 'submit') {
        await submitEmployerJob(job.id);
        toast.success(t.toasts.submitted);
      } else if (kind === 'deleteDraft') {
        await deleteEmployerJob(job.id);
        toast.success(t.toasts.deleted);
      } else if (kind === 'withdraw') {
        await withdrawJobRevision(job.id);
        toast.success(t.toasts.withdrawn);
      } else if (kind === 'pause') {
        await changeJobStatus(job.id, 'paused');
        toast.success(t.toasts.paused);
      } else if (kind === 'reopen') {
        await changeJobStatus(job.id, 'open');
        toast.success(t.toasts.reopened);
      }
      setConfirm(null);
      reload();
    } catch (err) {
      setConfirm(null);
      if (kind === 'submit' && err?.status === 422) {
        toast.error(t.toasts.invalid, { action: { label: t.actions.edit, onClick: () => navigate(editPath(job.id)) } });
      } else {
        showError(err);
      }
    }
  };

  const closeJob = async (reason) => {
    try {
      await changeJobStatus(closing.id, 'closed', reason);
      toast.success(t.toasts.closed);
      setClosing(null);
      reload();
    } catch (err) {
      showError(err);
    }
  };

  const confirmMeta = confirm && {
    submit: { title: t.confirm.submitTitle, text: t.confirm.submitText, label: t.actions.submit },
    deleteDraft: { title: t.confirm.deleteTitle, text: t.confirm.deleteText, label: t.actions.deleteDraft, tone: 'danger' },
    withdraw: { title: t.confirm.withdrawTitle, text: t.confirm.withdrawText, label: t.actions.withdraw },
    pause: { title: t.confirm.pauseTitle, text: t.confirm.pauseText, label: t.actions.pause },
    reopen: { title: t.confirm.reopenTitle, text: t.confirm.reopenText, label: t.actions.reopen },
  }[confirm.kind];

  const counts = data?.counts ?? {};
  const items = data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));
  const filtered = Boolean(q) || statusParam !== 'all';
  const profile = profileQuery.data;
  const employerCard = { name: profile?.displayName, verifiedAt: profile?.verifiedAt ?? null, logoUrl: profile?.logo?.url ?? null };

  let body;
  if (error && !data) {
    body = (
      <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
        <span className="me-auto">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  } else if (loading && !data) {
    body = <ListSkeleton />;
  } else if (!items.length) {
    body = filtered ? (
      <EmptyState
        icon="bi-search"
        title={t.emptyFilteredTitle}
        description={t.emptyFilteredText}
        action={
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() => {
              setSearchInput('');
              setSearchParams(new URLSearchParams());
            }}
          >
            {t.clearFilters}
          </button>
        }
      />
    ) : (
      <EmptyState
        icon="bi-megaphone"
        title={t.emptyTitle}
        description={t.emptyText}
        action={
          <Link to="/ntd/tin/moi" className="btn btn-primary">
            <i className="bi bi-plus-lg me-1" aria-hidden="true" />
            {t.create}
          </Link>
        }
      />
    );
  } else if (isDesktop) {
    body = (
      <div className={`card ${loading ? 'opacity-75' : ''}`} aria-busy={loading}>
        <table className="table align-middle mb-0 job-list-table">
          <thead>
            <tr>
              <th scope="col">{t.columns.title}</th>
              <th scope="col">{t.columns.status}</th>
              <th scope="col">{t.columns.deadline}</th>
              <th scope="col" className="text-center">
                {t.columns.applications}
              </th>
              <th scope="col">{t.columns.updated}</th>
              <th scope="col" className="text-end">
                <span className="visually-hidden">{t.columns.actions}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((job) => (
              <tr key={job.id}>
                <td>
                  <TitleCell job={job} industryName={industryName(job.industryId)} />
                </td>
                <td>
                  <StatusBadge domain="job" status={job.status} audience="employer" />
                </td>
                <td>
                  <Deadline value={job.applicationDeadline} />
                </td>
                <td className="text-center text-body-secondary">
                  {HAS_APPLICANTS.includes(job.status) ? (
                    <Link to={applicantsPath(job.id)} className="text-decoration-none" aria-label={`${t.actions.applicants}: ${job.title}`}>
                      {job.newApplications ?? '—'} / {job.totalApplications ?? '—'}
                    </Link>
                  ) : (
                    <>
                      {job.newApplications ?? '—'} / {job.totalApplications ?? '—'}
                    </>
                  )}
                </td>
                <td className="small text-body-secondary">
                  <span title={formatDateTime(job.updatedAt)}>{timeAgo(job.updatedAt)}</span>
                </td>
                <td className="text-end">
                  <ActionsMenu job={job} onAction={onAction} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  } else {
    body = (
      <ul className={`list-unstyled d-grid gap-2 mb-0 ${loading ? 'opacity-75' : ''}`} aria-busy={loading}>
        {items.map((job) => (
          <li key={job.id} className="card">
            <div className="card-body">
              <div className="d-flex gap-2 align-items-start">
                <div className="flex-grow-1 min-w-0">
                  <TitleCell job={job} industryName={industryName(job.industryId)} />
                </div>
                <ActionsMenu job={job} onAction={onAction} />
              </div>
              <div className="d-flex flex-wrap gap-3 align-items-center mt-2 small">
                <StatusBadge domain="job" status={job.status} audience="employer" />
                <span>
                  <span className="text-body-secondary">{t.columns.deadline}: </span>
                  <Deadline value={job.applicationDeadline} />
                </span>
                <span className="text-body-secondary">
                  {t.columns.updated}: {timeAgo(job.updatedAt)}
                </span>
              </div>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  const reason = reasonJob?.lastModeration;

  return (
    <>
      <PageHeader
        title={t.title}
        subtitle={data ? t.total(data.total) : null}
        actions={
          <Link to="/ntd/tin/moi" className="btn btn-primary">
            <i className="bi bi-plus-lg me-1" aria-hidden="true" />
            {t.create}
          </Link>
        }
      />

      <ul className="nav nav-pills flex-nowrap overflow-auto gap-1 mb-3 pb-1 job-list-pills" aria-label={t.tabsLabel}>
        {TABS.map((tab) => (
          <li key={tab} className="nav-item">
            <button
              type="button"
              className={`nav-link text-nowrap ${statusParam === tab ? 'active' : ''}`}
              aria-current={statusParam === tab ? 'true' : undefined}
              onClick={() => setParam('trang_thai', tab === 'all' ? '' : tab)}
            >
              {t.tabs[tab]}
              <span className={`badge rounded-pill ms-1 ${statusParam === tab ? 'text-bg-light' : 'text-bg-secondary'}`}>
                {counts[tab] ?? 0}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="row g-2 mb-3">
        <div className="col-sm-8 col-lg-6">
          <label htmlFor={searchId} className="visually-hidden">
            {t.search}
          </label>
          <div className="input-group">
            <span className="input-group-text" aria-hidden="true">
              <i className="bi bi-search" />
            </span>
            <input
              id={searchId}
              type="search"
              className="form-control"
              placeholder={t.search}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
        </div>
        <div className="col-sm-4 col-lg-3 ms-auto">
          <label htmlFor={sortId} className="visually-hidden">
            {t.sort}
          </label>
          <select id={sortId} className="form-select" value={sort} onChange={(e) => setParam('sap_xep', e.target.value === 'deadline' ? 'han_nop' : '')}>
            <option value="updated">{t.sortUpdated}</option>
            <option value="deadline">{t.sortDeadline}</option>
          </select>
        </div>
      </div>

      {error && data && (
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <span className="me-auto">{t.loadError}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
            {vi.common.retry}
          </button>
        </div>
      )}

      {body}

      {items.length > 0 && totalPages > 1 && (
        <div className="mt-3">
          <Pagination totalPages={totalPages} />
        </div>
      )}

      <ConfirmDialog
        show={Boolean(confirm)}
        title={confirmMeta ? confirmMeta.title(confirm.job.title || vi.jobs.detail.untitled) : ''}
        description={confirmMeta?.text}
        confirmLabel={confirmMeta?.label}
        tone={confirmMeta?.tone}
        onConfirm={runConfirm}
        onCancel={() => setConfirm(null)}
      />

      <CloseJobDialog job={closing} onConfirm={closeJob} onCancel={() => setClosing(null)} />

      <AppModal
        show={Boolean(reasonJob)}
        title={t.reasonDialog.title}
        onHide={() => setReasonJob(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline-secondary" onClick={() => setReasonJob(null)}>
              {vi.common.close}
            </button>
            {reasonJob && ['changes_requested', 'rejected'].includes(reasonJob.status) && (
              <Link to={editPath(reasonJob.id)} className="btn btn-primary">
                {t.actions.editResubmit}
              </Link>
            )}
          </>
        }
      >
        {reasonJob && (
          <>
            <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
              <strong>{reasonJob.title}</strong>
              <StatusBadge domain="job" status={reasonJob.status} audience="employer" />
            </div>
            {reason?.at && <p className="small text-body-secondary mb-2">{t.reasonDialog.at(formatDate(reason.at))}</p>}
            <p className={reason?.reason ? '' : 'text-body-secondary'}>{reason?.reason || t.reasonDialog.none}</p>
            {reason?.sections?.length > 0 && (
              <>
                <div className="fw-medium">{t.reasonDialog.sections}</div>
                <ul className="mb-0">
                  {reason.sections.map((s) => (
                    <li key={s}>{JOB_GROUPS.find((g) => g.id === s)?.label ?? s}</li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </AppModal>

      <JobPreviewModal
        show={Boolean(preview)}
        title={vi.jobEditor.previewTitle}
        job={preview}
        employer={employerCard}
        onHide={() => setPreview(null)}
      />
    </>
  );
}

