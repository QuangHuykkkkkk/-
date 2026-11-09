import { useState } from 'react';
import { Link } from 'react-router-dom';
import * as authApi from '../api/authApi';
import { setAccessToken } from '../api/client';
import DocumentTypeSelect from '../components/catalog/DocumentTypeSelect';
import IndustrySelect from '../components/catalog/IndustrySelect';
import JobTypeSelect from '../components/catalog/JobTypeSelect';
import LocationPicker from '../components/catalog/LocationPicker';
import SkillPicker from '../components/catalog/SkillPicker';
import ConfirmDialog from '../components/common/ConfirmDialog';
import EmptyState from '../components/common/EmptyState';
import FilterChips from '../components/common/FilterChips';
import JobCard from '../components/common/JobCard';
import PageHeader from '../components/common/PageHeader';
import Pagination from '../components/common/Pagination';
import StatusBadge from '../components/common/StatusBadge';
import VerifiedBadge from '../components/common/VerifiedBadge';
import WeekGrid from '../components/common/WeekGrid';
import { STORAGE_KEYS, USE_MOCK } from '../config';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useToast from '../hooks/useToast';
import vi from '../i18n/vi';
import { DEMO_AVAILABILITY, DEMO_JOB_SCHEDULE, DEMO_JOBS } from '../mocks/demoData';
import { invalidateMockAccessTokens, mockStats } from '../mocks/mockAdapter';
import { getStatuses, STATUS_TABLE } from '../utils/status';

const k = vi.kitchenSink;
const AUDIENCES = ['student', 'employer', 'admin'];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function Section({ title, children }) {
  return (
    <section className="mb-5">
      <h2 className="h5 fw-bold border-bottom pb-2 mb-3">{title}</h2>
      {children}
    </section>
  );
}

/** Trang /kitchen-sink (chỉ bật khi import.meta.env.DEV). */
export default function KitchenSinkPage() {
  useDocumentTitle(k.title);
  const toast = useToast();
  const { user } = useAuth();

  const [dark, setDark] = useState(() => document.documentElement.getAttribute('data-bs-theme') === 'dark');
  const [audience, setAudience] = useState('student');
  const [schedule, setSchedule] = useState(DEMO_AVAILABILITY);
  const [savedIds, setSavedIds] = useState([102]);
  const [dialog, setDialog] = useState(null); // 'default' | 'danger' | null
  const [filters, setFilters] = useState(k.filters);
  const [location, setLocation] = useState({ provinceId: null, districtId: null, wardId: null });
  const [industryId, setIndustryId] = useState(null);
  const [skills, setSkills] = useState([]);
  const [skillsSimple, setSkillsSimple] = useState([]);
  const [jobTypeId, setJobTypeId] = useState(null);
  const [documentTypeId, setDocumentTypeId] = useState(null);
  const [sessionResult, setSessionResult] = useState('');
  const [sessionRunning, setSessionRunning] = useState(false);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.setAttribute('data-bs-theme', next ? 'dark' : 'light');
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, next ? 'dark' : 'light');
    } catch {
      /* bỏ qua */
    }
  };

  const toggleSave = (job) =>
    setSavedIds((ids) => (ids.includes(job.id) ? ids.filter((id) => id !== job.id) : [...ids, job.id]));

  const runSessionTest = async () => {
    setSessionRunning(true);
    const before = mockStats.refreshCalls;
    invalidateMockAccessTokens();
    setAccessToken('expired-token');
    const results = await Promise.allSettled([authApi.getMe(), authApi.getMe(), authApi.getMe()]);
    const ok = results.filter((r) => r.status === 'fulfilled').length;
    setSessionResult(k.sessionResult(mockStats.refreshCalls - before, ok));
    setSessionRunning(false);
  };

  return (
    <div className="app-container py-4">
      <PageHeader
        title={k.title}
        subtitle={k.subtitle}
        actions={
          <div className="form-check form-switch m-0 d-flex align-items-center gap-2">
            <input className="form-check-input" type="checkbox" role="switch" id="ks-dark" checked={dark} onChange={toggleTheme} />
            <label className="form-check-label" htmlFor="ks-dark">
              {k.darkMode}
            </label>
          </div>
        }
      />

      <Section title={k.statusBadge}>
        <div className="btn-group mb-3" role="group" aria-label={k.audience}>
          {AUDIENCES.map((a) => (
            <button
              key={a}
              type="button"
              className={`btn btn-sm ${audience === a ? 'btn-primary' : 'btn-outline-primary'}`}
              aria-pressed={audience === a}
              onClick={() => setAudience(a)}
            >
              {vi.roles[a]}
            </button>
          ))}
        </div>
        <div className="d-grid gap-3">
          {Object.keys(STATUS_TABLE).map((domain) => (
            <div key={domain}>
              <div className="small fw-semibold text-body-secondary mb-1">
                {vi.status.domains[domain]} <code>({domain})</code>
              </div>
              <div className="d-flex flex-wrap gap-2">
                {getStatuses(domain).map((status) => (
                  <StatusBadge key={status} domain={domain} status={status} audience={audience} />
                ))}
              </div>
            </div>
          ))}
          <div>
            <div className="small fw-semibold text-body-secondary mb-1">{k.sizeMd}</div>
            <div className="d-flex flex-wrap gap-2">
              <StatusBadge domain="application" status="interviewing" size="md" audience={audience} />
              <StatusBadge domain="offer" status="pending" size="md" audience={audience} />
              <StatusBadge domain="account" status="locked" size="md" />
            </div>
          </div>
        </div>
      </Section>

      <Section title={k.verifiedBadge}>
        <div className="d-flex flex-wrap gap-3">
          <VerifiedBadge verifiedAt="2026-08-20T09:00:00.000Z" />
          <VerifiedBadge verifiedAt={null} />
        </div>
      </Section>

      <Section title={k.jobCard}>
        <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-3">
          {DEMO_JOBS.map(({ job, matchScore, applied }) => (
            <div className="col" key={job.id}>
              <JobCard
                job={job}
                matchScore={matchScore}
                applied={applied}
                saved={savedIds.includes(job.id)}
                onToggleSave={toggleSave}
              />
            </div>
          ))}
          <div className="col">
            <JobCard.Skeleton />
          </div>
        </div>
      </Section>

      <Section title={k.weekGridEdit}>
        <WeekGrid mode="edit" value={schedule} onChange={setSchedule} />
        <details className="mt-2 small">
          <summary>{k.selectedSlots}</summary>
          <pre className="bg-body-tertiary p-2 rounded mt-2 mb-0">{JSON.stringify(schedule, null, 2)}</pre>
        </details>
      </Section>

      <Section title={k.weekGridView}>
        <WeekGrid mode="view" value={schedule} />
      </Section>

      <Section title={k.weekGridCompare}>
        <WeekGrid mode="compare" value={schedule} compareWith={DEMO_JOB_SCHEDULE} />
      </Section>

      <Section title={k.weekGridMobile}>
        <div className="row g-4">
          <div className="col-12 col-md-6 col-xl-4">
            <WeekGrid mode="edit" value={schedule} onChange={setSchedule} layout="list" />
          </div>
          <div className="col-12 col-md-6 col-xl-4">
            <WeekGrid mode="view" value={schedule} layout="list" />
          </div>
          <div className="col-12 col-md-6 col-xl-4">
            <WeekGrid mode="compare" value={schedule} compareWith={DEMO_JOB_SCHEDULE} layout="list" />
          </div>
        </div>
      </Section>

      <Section title={k.catalogPickers}>
        <div className="d-grid gap-4">
          <div>
            <h3 className="h6 text-body-secondary">LocationPicker (requiredLevel="ward")</h3>
            <LocationPicker value={location} onChange={setLocation} requiredLevel="ward" />
          </div>
          <div className="row g-3">
            <div className="col-12 col-md-4">
              <IndustrySelect value={industryId} onChange={setIndustryId} required />
            </div>
            <div className="col-12 col-md-4">
              <JobTypeSelect value={jobTypeId} onChange={setJobTypeId} />
            </div>
            <div className="col-12 col-md-4">
              <DocumentTypeSelect value={documentTypeId} onChange={setDocumentTypeId} />
            </div>
          </div>
          <div className="row g-4">
            <div className="col-12 col-lg-6">
              <h3 className="h6 text-body-secondary">SkillPicker (withRequiredToggle)</h3>
              <SkillPicker value={skills} onChange={setSkills} withRequiredToggle />
            </div>
            <div className="col-12 col-lg-6">
              <h3 className="h6 text-body-secondary">SkillPicker (max=3)</h3>
              <SkillPicker value={skillsSimple} onChange={setSkillsSimple} max={3} label={k.skillsMax3} />
            </div>
          </div>
          <details className="small">
            <summary>{k.selectedSlots}</summary>
            <pre className="bg-body-tertiary p-2 rounded mt-2 mb-0">
              {JSON.stringify({ location, industryId, jobTypeId, documentTypeId, skills, skillsSimple }, null, 2)}
            </pre>
          </details>
        </div>
      </Section>

      <Section title={k.confirmDialog}>
        <div className="d-flex flex-wrap gap-2">
          <button type="button" className="btn btn-outline-primary" onClick={() => setDialog('default')}>
            {k.openDefault}
          </button>
          <button type="button" className="btn btn-outline-danger" onClick={() => setDialog('danger')}>
            {k.openDanger}
          </button>
        </div>
        <ConfirmDialog
          show={dialog === 'default'}
          title={k.confirmDefaultTitle}
          description={k.confirmDefaultText}
          confirmLabel={k.confirmDefaultLabel}
          onConfirm={async () => {
            await sleep(1200);
            setDialog(null);
            toast.success(k.confirmed());
          }}
          onCancel={() => {
            setDialog(null);
            toast.info(k.cancelled);
          }}
        />
        <ConfirmDialog
          show={dialog === 'danger'}
          tone="danger"
          title={k.confirmDangerTitle}
          description={k.confirmDangerText}
          confirmLabel={k.confirmDangerLabel}
          requireReason
          reasonPresets={k.reasonPresets}
          onConfirm={async (reason) => {
            await sleep(1200);
            setDialog(null);
            toast.success(k.confirmed(reason));
          }}
          onCancel={() => setDialog(null)}
        />
      </Section>

      <Section title={k.emptyState}>
        <div className="card">
          <EmptyState
            icon="bi-file-earmark-text"
            title={k.emptyTitle}
            description={k.emptyText}
            action={
              <Link to="/viec-lam" className="btn btn-primary">
                {k.emptyAction}
              </Link>
            }
          />
        </div>
      </Section>

      <Section title={k.pageHeader}>
        <div className="card card-body">
          <PageHeader
            title={k.pageHeaderTitle}
            subtitle={k.pageHeaderSubtitle}
            breadcrumbs={[{ label: vi.dashboard.employerArea, to: '/ntd' }, { label: k.pageHeaderTitle }]}
            actions={
              <button type="button" className="btn btn-primary">
                <i className="bi bi-plus-lg me-1" aria-hidden="true" />
                {k.pageHeaderAction}
              </button>
            }
          />
        </div>
      </Section>

      <Section title={k.pagination}>
        <Pagination totalPages={12} />
      </Section>

      <Section title={k.filterChips}>
        <FilterChips
          filters={filters}
          onRemove={(key) => setFilters((list) => list.filter((f) => f.key !== key))}
          onClearAll={() => setFilters([])}
        />
        {filters.length === 0 && (
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setFilters(k.filters)}>
            {k.resetFilters}
          </button>
        )}
      </Section>

      <Section title={k.toast}>
        <div className="d-flex flex-wrap gap-2">
          <button type="button" className="btn btn-outline-success" onClick={() => toast.success(k.toastSuccessMsg)}>
            {k.toastSuccess}
          </button>
          <button type="button" className="btn btn-outline-danger" onClick={() => toast.error(k.toastErrorMsg)}>
            {k.toastError}
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() =>
              toast.success(k.toastUndoMsg, {
                action: { label: vi.common.undo, onClick: () => toast.info(k.toastUndone) },
              })
            }
          >
            {k.toastUndo}
          </button>
        </div>
      </Section>

      {USE_MOCK && (
        <Section title={k.session}>
          <p className="small text-body-secondary">{k.sessionText}</p>
          <button type="button" className="btn btn-outline-primary" onClick={runSessionTest} disabled={!user || sessionRunning}>
            {sessionRunning && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {k.sessionRun}
          </button>
          {!user && <p className="small text-body-secondary mt-2 mb-0">{k.sessionNeedLogin}</p>}
          {sessionResult && (
            <div className="alert alert-info small mt-2 mb-0" role="status">
              {sessionResult}
            </div>
          )}
        </Section>
      )}

      <Section title={k.errorPages}>
        <div className="d-flex flex-wrap gap-2">
          <Link className="btn btn-sm btn-outline-secondary" to="/403">403</Link>
          <Link className="btn btn-sm btn-outline-secondary" to="/khong-ton-tai">404</Link>
          <Link className="btn btn-sm btn-outline-secondary" to="/500">500</Link>
          <Link className="btn btn-sm btn-outline-secondary" to="/tai-khoan-bi-khoa">{vi.errors.lockedTitle}</Link>
          <Link className="btn btn-sm btn-outline-secondary" to="/tin-khong-ton-tai">{vi.errors.jobGoneTitle}</Link>
        </div>
      </Section>
    </div>
  );
}
