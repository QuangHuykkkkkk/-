import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as companyApi from '../../api/companyApi';
import * as jobApi from '../../api/jobApi';
import EmptyState from '../../components/common/EmptyState';
import JobCard from '../../components/common/JobCard';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import CompanyLogo from '../../components/companies/CompanyLogo';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import { formatDate } from '../../utils/format';
import { toJobCard } from '../../utils/jobFormat';
import ApiErrorAlert from '../auth/ApiErrorAlert';

const t = vi.companies;
const JOBS_PAGE_SIZE = 24;

function Stat({ value, label }) {
  return (
    <div className="col">
      <div className="fs-4 fw-bold">{value}</div>
      <div className="small text-body-secondary">{label}</div>
    </div>
  );
}

function InfoLine({ icon, label, children }) {
  return (
    <div className="d-flex gap-2 mb-2">
      <i className={`bi ${icon} text-primary`} aria-hidden="true" />
      <div>
        <div className="small text-body-secondary">{label}</div>
        <div>{children}</div>
      </div>
    </div>
  );
}

/** Website do đơn vị tự khai — chỉ nhận http(s) để tránh link javascript: */
const safeWebsite = (url) => {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
};

/** Trang công khai: thông tin một nhà tuyển dụng + việc đang tuyển. */
export default function CompanyDetailPage() {
  const { slugId } = useParams();
  const [state, setState] = useState({ loading: true, error: null, company: null, jobs: null });
  useDocumentTitle(state.company?.name ?? t.title);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const company = await companyApi.getCompany(slugId);
      const jobs = await jobApi.searchJobs({ employerId: company.id, pageSize: JOBS_PAGE_SIZE });
      setState({ loading: false, error: null, company, jobs });
    } catch (error) {
      setState({ loading: false, error, company: null, jobs: null });
    }
  }, [slugId]);

  useEffect(() => {
    load();
  }, [load]);

  const back = (
    <Link to="/nha-tuyen-dung" className="small d-inline-block mb-3">
      <i className="bi bi-arrow-left me-1" aria-hidden="true" />
      {t.back}
    </Link>
  );

  if (state.error?.status === 404) {
    return (
      <div className="app-container py-4">
        {back}
        <EmptyState
          icon="bi-building-x"
          title={t.notFound}
          action={
            <Link to="/nha-tuyen-dung" className="btn btn-primary">
              {t.back}
            </Link>
          }
        />
      </div>
    );
  }
  if (state.error) {
    return (
      <div className="app-container py-4">
        {back}
        <ApiErrorAlert error={state.error} onRetry={load} />
      </div>
    );
  }
  if (!state.company) {
    return (
      <div className="app-container py-4">
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      </div>
    );
  }

  const { company, jobs } = state;
  const website = company.website ? safeWebsite(company.website) : null;

  return (
    <div className="app-container py-4">
      {back}
      <header className="card mb-4">
        <div className="card-body d-flex flex-wrap gap-3 align-items-center">
          <CompanyLogo company={company} size={80} />
          <div className="flex-grow-1">
            <h1 className="h3 fw-bold mb-1">{company.name}</h1>
            <div className="d-flex flex-wrap align-items-center gap-2 small text-body-secondary">
              <VerifiedBadge verifiedAt={company.verifiedAt} />
              <span>{t.types[company.type]}</span>
              {company.province && (
                <span>
                  <i className="bi bi-geo-alt me-1" aria-hidden="true" />
                  {company.province}
                </span>
              )}
              <span>{t.memberSince(formatDate(company.memberSince))}</span>
            </div>
          </div>
          <div className="row row-cols-3 text-center g-3 flex-shrink-0" style={{ minWidth: 280 }}>
            <Stat value={company.openJobs} label={t.statsOpen} />
            <Stat value={company.stats.postedJobs} label={t.statsPosted} />
            <Stat value={company.stats.hired} label={t.statsHired} />
          </div>
        </div>
      </header>

      <div className="row g-4">
        <div className="col-lg-8">
          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h5 fw-semibold mb-3">{t.about}</h2>
              {company.description ? (
                <div style={{ whiteSpace: 'pre-line' }}>{company.description}</div>
              ) : (
                <p className="text-body-secondary mb-0">{t.noDescription}</p>
              )}
            </div>
          </section>

          <section>
            <h2 className="h5 fw-semibold mb-3">
              {t.jobsTitle} <span className="badge text-bg-secondary align-middle">{jobs.total}</span>
            </h2>
            {jobs.items.length === 0 ? (
              <EmptyState icon="bi-briefcase" title={t.noJobs} />
            ) : (
              <div className="row row-cols-1 row-cols-md-2 g-3">
                {jobs.items.map((job) => (
                  <div className="col" key={job.id}>
                    <JobCard job={toJobCard(job)} />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="col-lg-4">
          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold text-body-secondary text-uppercase small mb-3">{t.info}</h2>
              {company.industry && (
                <InfoLine icon="bi-tags" label={t.industry}>
                  {company.industry.name}
                </InfoLine>
              )}
              {company.size && (
                <InfoLine icon="bi-people" label={t.size}>
                  {company.size}
                </InfoLine>
              )}
              {company.address && (
                <InfoLine icon="bi-geo-alt" label={t.address}>
                  {company.address}
                  {company.province && `, ${company.province}`}
                </InfoLine>
              )}
              {website && (
                <InfoLine icon="bi-globe" label={t.website}>
                  <a href={website} target="_blank" rel="noreferrer nofollow" className="text-break">
                    {company.website}
                  </a>
                </InfoLine>
              )}
              <InfoLine icon="bi-patch-check" label={vi.verified.verified}>
                {company.verifiedAt ? t.verifiedSince(formatDate(company.verifiedAt)) : '—'}
              </InfoLine>
            </div>
          </section>
          <section className="card border-success-subtle bg-success-subtle mb-3">
            <div className="card-body small">
              <i className="bi bi-shield-check me-1" aria-hidden="true" />
              {t.verifiedNote}
            </div>
          </section>
          <section className="card border-warning-subtle bg-warning-subtle">
            <div className="card-body small">
              <i className="bi bi-shield-exclamation me-1" aria-hidden="true" />
              {t.safetyNote}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
