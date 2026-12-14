import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getEmployerPublicJobs, getPublicEmployer } from '../../api/publicApi';
import EmptyState from '../../components/common/EmptyState';
import JobCard from '../../components/common/JobCard';
import ConnectedJobCard from '../../components/jobs/ConnectedJobCard';
import usePendingSave from '../../hooks/usePendingSave';
import Pagination from '../../components/common/Pagination';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import ReportButton from '../../components/reports/ReportButton';
import RichText from '../../components/jobs/RichText';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useMetaDescription from '../../hooks/useMetaDescription';
import vi from '../../i18n/vi';
import { formatDate } from '../../utils/format';
import './EmployerPublicPage.css';

const t = vi.employerPage;
const PAGE_SIZE = 9;

function InfoRow({ label, children }) {
  return (
    <div className="row g-1 mb-2">
      <dt className="col-sm-4 fw-normal text-body-secondary">{label}</dt>
      <dd className="col-sm-8 mb-0">{children || '—'}</dd>
    </div>
  );
}

/** Trang công khai của nhà tuyển dụng: /nha-tuyen-dung/:slug */
export default function EmployerPublicPage() {
  usePendingSave();
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);

  const profile = useFetch(() => getPublicEmployer(slug), [slug]);
  const jobs = useFetch(() => getEmployerPublicJobs(slug, { page, pageSize: PAGE_SIZE }), [slug, page]);
  const employer = profile.data?.employer;
  const verifiedInfo = profile.data?.verifiedInfo;
  const area = employer ? [employer.area?.ward, employer.area?.province].filter(Boolean).join(', ') : '';

  useDocumentTitle(employer?.name ?? (profile.error ? t.notFound : undefined));
  useMetaDescription(employer ? t.metaDescription(employer.name, area, jobs.data?.total ?? 0) : undefined);

  if (profile.error) {
    return (
      <div className="app-container py-5">
        {profile.error.status === 404 ? (
          <EmptyState
            icon="bi-building-x"
            title={t.notFound}
            description={t.notFoundText}
            action={
              <Link to="/viec-lam" className="btn btn-primary">
                {vi.errors.findOtherJobs}
              </Link>
            }
          />
        ) : (
          <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
            <span className="me-auto">{t.loadError}</span>
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={profile.reload}>
              {vi.common.retry}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (!employer) {
    return (
      <div aria-busy="true" className="placeholder-glow">
        <span className="visually-hidden">{vi.common.loading}</span>
        <div className="employer-cover" />
        <div className="app-container py-4">
          <span className="placeholder col-6 placeholder-lg d-block mb-3" />
          <span className="placeholder col-12 d-block mb-2" style={{ height: 120 }} />
        </div>
      </div>
    );
  }

  const totalPages = Math.ceil((jobs.data?.total ?? 0) / PAGE_SIZE);

  return (
    <>
      <section className="employer-cover" aria-labelledby="employer-name">
        <div className="app-container employer-cover-inner">
          {employer.logoUrl ? (
            <img src={employer.logoUrl} alt="" className="employer-logo" />
          ) : (
            <span className="employer-logo" aria-hidden="true">
              {employer.name.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <h1 id="employer-name" className="h2 fw-bold mb-1">
              {employer.name}
            </h1>
            <div className="d-flex flex-wrap align-items-center gap-2">
              {employer.employerType && <span>{vi.employerTypes[employer.employerType]?.label}</span>}
              {area && (
                <span>
                  <i className="bi bi-geo-alt me-1" aria-hidden="true" />
                  {area}
                </span>
              )}
              <VerifiedBadge verifiedAt={employer.verifiedAt} />
            </div>
          </div>
        </div>
      </section>

      <div className="app-container py-4">
        <div className="row g-3 mb-4">
          <div className="col-lg-5">
            {verifiedInfo ? (
              <section className="card h-100 border-success" aria-labelledby="verified-title">
                <div className="card-body">
                  <h2 id="verified-title" className="h5 fw-bold text-success-emphasis">
                    <i className="bi bi-shield-fill-check me-2" aria-hidden="true" />
                    {t.verifiedTitle}
                  </h2>
                  <dl className="mb-0">
                    <InfoRow label={t.legalName}>{verifiedInfo.legalName}</InfoRow>
                    <InfoRow label={t.taxCode}>
                      <span className="font-monospace">{verifiedInfo.taxCode}</span>
                    </InfoRow>
                    <InfoRow label={t.registeredAddress}>{verifiedInfo.registeredAddress}</InfoRow>
                    <InfoRow label={t.verifiedAt}>{formatDate(verifiedInfo.verifiedAt)}</InfoRow>
                  </dl>
                </div>
              </section>
            ) : (
              <section className="card h-100 bg-body-tertiary" aria-labelledby="verified-title">
                <div className="card-body">
                  <h2 id="verified-title" className="h5 fw-bold text-body-secondary">
                    <i className="bi bi-shield me-2" aria-hidden="true" />
                    {t.unverifiedTitle}
                  </h2>
                  <p className="mb-0 text-body-secondary">{t.unverifiedText}</p>
                </div>
              </section>
            )}
          </div>
          <div className="col-lg-7">
            <section className="card h-100" aria-labelledby="about-title">
              <div className="card-body">
                <h2 id="about-title" className="h5 fw-bold mb-1">
                  {t.aboutTitle}
                </h2>
                <p className="small text-body-secondary">{t.aboutHint}</p>
                <div className="mb-3">
                  <RichText text={employer.description} emptyText={t.noDescription} />
                </div>
                <dl className="mb-0">
                  <InfoRow label={t.industry}>{employer.industries.map((x) => x.name).join(', ')}</InfoRow>
                  <InfoRow label={t.website}>
                    {employer.website && (
                      <a href={employer.website} target="_blank" rel="noopener noreferrer nofollow">
                        {employer.website.replace(/^https?:\/\//, '')}
                      </a>
                    )}
                  </InfoRow>
                  <InfoRow label={t.address}>{employer.addressText}</InfoRow>
                </dl>
                <ReportButton
                  target={{ type: 'employer', id: employer.id, title: employer.name }}
                  employerId={employer.id}
                  label={vi.reports.reportEmployer}
                  className="btn btn-link btn-sm text-danger-emphasis px-0 mt-2"
                />
              </div>
            </section>
          </div>
        </div>

        <section aria-labelledby="employer-jobs-title">
          <div className="d-flex align-items-baseline gap-2 mb-3">
            <h2 id="employer-jobs-title" className="h4 fw-bold mb-0">
              {t.jobsTitle}
            </h2>
            {jobs.data && <span className="text-body-secondary">{t.jobsCount(jobs.data.total)}</span>}
          </div>

          {jobs.error && (
            <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
              <span className="me-auto">{vi.jobSearch.loadError}</span>
              <button type="button" className="btn btn-sm btn-outline-danger" onClick={jobs.reload}>
                {vi.common.retry}
              </button>
            </div>
          )}
          {!jobs.error && !jobs.data && (
            <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-3">
              {[1, 2, 3].map((n) => (
                <div className="col" key={n}>
                  <JobCard.Skeleton />
                </div>
              ))}
            </div>
          )}
          {jobs.data && jobs.data.items.length === 0 && (
            <EmptyState icon="bi-briefcase" title={t.noJobs} description={t.noJobsText} />
          )}
          {jobs.data && jobs.data.items.length > 0 && (
            <div className={`row row-cols-1 row-cols-md-2 row-cols-lg-3 g-3 ${jobs.loading ? 'opacity-75' : ''}`}>
              {jobs.data.items.map((job) => (
                <div className="col" key={job.id}>
                  <ConnectedJobCard job={job} />
                </div>
              ))}
            </div>
          )}
          {totalPages > 1 && (
            <div className="mt-4">
              <Pagination totalPages={totalPages} loading={jobs.loading} />
            </div>
          )}
        </section>
      </div>
    </>
  );
}
