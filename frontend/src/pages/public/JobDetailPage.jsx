import { useEffect } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { getPublicJob, getSimilarJobs } from '../../api/publicApi';
import JobCard from '../../components/common/JobCard';
import ConnectedJobCard from '../../components/jobs/ConnectedJobCard';
import usePendingSave from '../../hooks/usePendingSave';
import JobDetailView from '../../components/jobs/JobDetailView';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useMetaDescription from '../../hooks/useMetaDescription';
import vi from '../../i18n/vi';
import { formatSalary } from '../../utils/format';

const t = vi.publicJob;

/** Lấy id ở phần cuối "slug-id" */
const parseId = (slugId = '') => {
  const id = Number(String(slugId).split('-').pop());
  return Number.isInteger(id) && id > 0 ? id : null;
};

function SimilarJobs({ title, jobs, columns = 'row-cols-lg-4' }) {
  if (!jobs?.length) return null;
  return (
    <section className="mt-5" aria-labelledby="similar-title">
      <h2 id="similar-title" className="h4 fw-bold mb-3">
        {title}
      </h2>
      <div className={`row row-cols-1 row-cols-md-2 ${columns} g-3`}>
        {jobs.map((job) => (
          <div className="col" key={job.id}>
            <ConnectedJobCard job={job} />
          </div>
        ))}
      </div>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div className="row g-4 placeholder-glow" aria-busy="true">
      <span className="visually-hidden">{vi.job.loading}</span>
      <div className="col-lg-8">
        <span className="placeholder col-8 placeholder-lg d-block mb-3" style={{ height: 32 }} />
        <span className="placeholder col-5 d-block mb-4" />
        <div className="row row-cols-2 row-cols-md-4 g-2 mb-4">
          {[1, 2, 3, 4].map((n) => (
            <div className="col" key={n}>
              <span className="placeholder w-100 rounded" style={{ height: 72 }} />
            </div>
          ))}
        </div>
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className="placeholder col-12 d-block mb-2" />
        ))}
      </div>
      <div className="col-lg-4">
        <span className="placeholder w-100 rounded d-block mb-3" style={{ height: 140 }} />
        <span className="placeholder w-100 rounded d-block" style={{ height: 120 }} />
      </div>
    </div>
  );
}

/** Chi tiết việc làm công khai: /viec-lam/:slugId (ví dụ /viec-lam/phuc-vu-quan-ca-phe-1024) */
export default function JobDetailPage() {
  usePendingSave();
  const { slugId } = useParams();
  const id = parseId(slugId);
  const navigate = useNavigate();
  const location = useLocation();

  const detail = useFetch(
    () => (id ? getPublicJob(id) : Promise.reject({ status: 404, data: {} })),
    [id],
  );
  const job = detail.data?.job?.id === id ? detail.data.job : null;
  const employer = job ? detail.data.employer : null;
  const goneError = detail.error && [404, 410].includes(detail.error.status) ? detail.error : null;
  const similar = useFetch(() => (id ? getSimilarJobs(id, goneError ? 3 : 4) : Promise.resolve([])), [id, Boolean(goneError)]);

  // Sai slug → chuyển về đúng slug (thay thế lịch sử)
  useEffect(() => {
    if (job && `${job.slug}-${job.id}` !== slugId) {
      navigate(`/viec-lam/${job.slug}-${job.id}${location.search}`, { replace: true });
    }
  }, [job, slugId, navigate, location.search]);

  const goneTitle = goneError?.data?.title;
  const salary = job ? (job.salaryNegotiable ? vi.job.negotiable : formatSalary(job.salaryMin, job.salaryMax, job.salaryUnit)) : '';
  const area = job ? [job.area?.ward, job.area?.province].filter(Boolean).join(', ') : '';
  useDocumentTitle(job?.title ?? (goneError ? goneTitle || t.goneTitle : undefined));
  useMetaDescription(job ? t.metaDescription(job.title, employer.name, salary, area) : goneError ? t.goneTitle : undefined);

  const breadcrumb = (
    <nav aria-label={vi.common.breadcrumb} className="mb-3">
      <ol className="breadcrumb small mb-0">
        <li className="breadcrumb-item">
          <Link to="/">{vi.common.homePage}</Link>
        </li>
        <li className="breadcrumb-item">
          <Link to="/viec-lam">{vi.nav.findJobs}</Link>
        </li>
        <li className="breadcrumb-item active text-truncate" aria-current="page" style={{ maxWidth: '50vw' }}>
          {job?.title ?? goneTitle ?? t.goneTitle}
        </li>
      </ol>
    </nav>
  );

  let content;
  if (goneError) {
    const reason = goneError.status === 410 ? goneError.data?.reason : 'missing';
    content = (
      <>
        <div className="card border-0 bg-body-tertiary text-center py-5 px-3">
          <i className="bi bi-file-earmark-x display-5 text-body-secondary" aria-hidden="true" />
          <h1 className="h3 fw-bold mt-3">{goneTitle || t.goneTitle}</h1>
          {goneTitle && <p className="fw-semibold text-danger-emphasis mb-1">{t.goneTitle}</p>}
          <p className="text-body-secondary">{t.goneReason[reason] ?? t.goneReason.missing}</p>
          <div className="d-flex justify-content-center gap-2 flex-wrap">
            <Link to="/viec-lam" className="btn btn-primary">
              {vi.errors.findOtherJobs}
            </Link>
            <Link to="/" className="btn btn-outline-secondary">
              {vi.common.backHome}
            </Link>
          </div>
        </div>
        <SimilarJobs title={t.goneSimilar} jobs={similar.data} columns="row-cols-lg-3" />
      </>
    );
  } else if (detail.error) {
    content = (
      <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
        <span className="me-auto">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={detail.reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  } else if (!job) {
    content = <DetailSkeleton />;
  } else {
    content = (
      <>
        <JobDetailView job={job} employer={employer} mode="public" />
        <SimilarJobs title={t.similarTitle} jobs={similar.data} />
      </>
    );
  }

  return (
    <div className="app-container py-4">
      {breadcrumb}
      {content}
    </div>
  );
}
