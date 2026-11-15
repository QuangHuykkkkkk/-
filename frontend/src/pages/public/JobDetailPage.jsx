import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as jobApi from '../../api/jobApi';
import * as recruitmentApi from '../../api/recruitmentApi';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import PublicJobDetailView from '../../components/jobs/PublicJobDetailView';
import ReportDialog from '../../components/jobs/ReportDialog';
import ApplyDialog from '../../components/recruitment/ApplyDialog';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { daysUntil, formatDate } from '../../utils/format';
import { jobSalaryText } from '../../utils/jobFormat';
import ApiErrorAlert from '../auth/ApiErrorAlert';
import JobGonePage from '../errors/JobGonePage';

const t = vi.jobBoard.detail;

/** Trang công khai: chi tiết việc làm. */
export default function JobDetailPage() {
  const { slugId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [reporting, setReporting] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(false);
  const [state, setState] = useState({ loading: true, error: null, job: null });
  useDocumentTitle(state.job?.title ?? vi.jobBoard.search.title);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      setState({ loading: false, error: null, job: await jobApi.getJob(slugId) });
    } catch (error) {
      setState({ loading: false, error, job: null });
    }
  }, [slugId]);

  useEffect(() => {
    load();
  }, [load]);

  // Sinh viên: kiểm tra đã ứng tuyển tin này chưa (đơn đã rút thì được ứng tuyển lại)
  const jobId = state.job?.id;
  useEffect(() => {
    if (user?.role !== 'student' || !jobId) return;
    recruitmentApi
      .myApplications()
      .then((items) => setApplied(items.some((a) => a.job.id === jobId && a.status !== 'withdrawn')))
      .catch(() => {});
  }, [user?.role, jobId]);

  if (state.loading && !state.job) {
    return (
      <div className="app-container py-5 d-flex align-items-center gap-2 text-body-secondary">
        <span className="spinner-border spinner-border-sm" aria-hidden="true" />
        {vi.common.loading}
      </div>
    );
  }
  if (state.error?.status === 404) return <JobGonePage />;
  if (state.error) {
    return (
      <div className="app-container py-5">
        <ApiErrorAlert error={state.error} onRetry={load} />
      </div>
    );
  }

  const job = state.job;
  const days = daysUntil(job.deadline);
  const accepting = job.status === 'open' && (days === null || days >= 0);

  const applyCard = (
    <section className="card mb-4 border-primary-subtle">
      <div className="card-body">
        <div className="fs-5 fw-bold text-primary mb-1">{jobSalaryText(job)}</div>
        {job.deadline && (
          <div className="small text-body-secondary mb-3">
            {t.deadline}: {formatDate(job.deadline)}
            {days !== null && days >= 0 && ` · ${vi.job.daysLeft(days)}`}
          </div>
        )}
        {accepting ? (
          <>
            {!user && (
              <Link to={`/dang-nhap?next=${encodeURIComponent(`/viec-lam/${slugId}`)}`} className="btn btn-primary w-100">
                {t.applyLogin}
              </Link>
            )}
            {user?.role === 'student' &&
              (applied ? (
                <>
                  <div className="alert alert-success small py-2 mb-2">
                    <i className="bi bi-check-circle-fill me-1" aria-hidden="true" />
                    {vi.recruit.apply.applied}
                  </div>
                  <Link to="/sinh-vien/don-ung-tuyen" className="btn btn-outline-primary w-100">
                    {vi.recruit.apply.viewMine}
                  </Link>
                </>
              ) : (
                <button type="button" className="btn btn-primary w-100" onClick={() => setApplying(true)}>
                  <i className="bi bi-send me-1" aria-hidden="true" />
                  {vi.recruit.apply.button}
                </button>
              ))}
            {user && user.role !== 'student' && <div className="small text-body-secondary">{vi.recruit.apply.onlyStudents}</div>}
          </>
        ) : (
          <div className="alert alert-secondary small mb-0">{job.status === 'paused' ? t.paused : t.closed}</div>
        )}
        <hr />
        {/* Báo cáo vi phạm: sinh viên / nhà tuyển dụng khác; khách được mời đăng nhập */}
        {user && user.role !== 'admin' && (
          <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => setReporting(true)}>
            <i className="bi bi-flag me-1" aria-hidden="true" />
            {vi.report.button}
          </button>
        )}
        {!user && (
          <Link to={`/dang-nhap?next=${encodeURIComponent(`/viec-lam/${slugId}`)}`} className="btn btn-link btn-sm text-danger p-0">
            <i className="bi bi-flag me-1" aria-hidden="true" />
            {vi.report.loginToReport}
          </Link>
        )}
      </div>
    </section>
  );

  return (
    <div className="app-container py-4">
      <PageHeader
        title={job.title}
        breadcrumbs={[{ label: vi.jobBoard.search.title, to: '/viec-lam' }, { label: job.title }]}
        subtitle={
          <span className="d-flex flex-wrap gap-3 small">
            <span>
              <i className="bi bi-building me-1" aria-hidden="true" />
              {job.employerName}
            </span>
            {job.publishedAt && <span>{t.published(formatDate(job.publishedAt))}</span>}
            <span>{t.views(job.viewCount)}</span>
          </span>
        }
        actions={!accepting && <StatusBadge domain="job" status={job.status} />}
      />
      <PublicJobDetailView job={job} aside={applyCard} />
      <ApplyDialog
        show={applying}
        job={job}
        onClose={() => setApplying(false)}
        onApplied={() => {
          setApplying(false);
          setApplied(true);
          toast.success(vi.recruit.apply.sent);
        }}
      />
      <ReportDialog
        show={reporting}
        targetType="job"
        targetId={job.id}
        onClose={() => setReporting(false)}
        onSent={() => {
          setReporting(false);
          toast.success(vi.report.sent);
        }}
      />
    </div>
  );
}
