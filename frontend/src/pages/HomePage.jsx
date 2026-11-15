import { useEffect, useId, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as companyApi from '../api/companyApi';
import * as jobApi from '../api/jobApi';
import JobCard from '../components/common/JobCard';
import VerifiedBadge from '../components/common/VerifiedBadge';
import CompanyLogo from '../components/companies/CompanyLogo';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import vi from '../i18n/vi';
import { companyPath, toJobCard } from '../utils/jobFormat';

const text = vi.home;
const LATEST_JOBS = 6;
const FEATURED_COMPANIES = 6;
const TOP_INDUSTRIES = 12;

/** Lối tắt tìm kiếm phổ biến → tham số URL của trang Tìm việc */
const QUICK_LINKS = [
  { key: 'weekend', icon: 'bi-calendar-week', to: '/viec-lam?ngay=6,7' },
  { key: 'remote', icon: 'bi-laptop', to: '/viec-lam?hinh-thuc=remote' },
  { key: 'hourly', icon: 'bi-clock', to: '/viec-lam?luong=hourly' },
];

function SectionTitle({ id, title, linkTo, linkLabel }) {
  return (
    <div className="d-flex flex-wrap align-items-baseline justify-content-between gap-2 mb-3">
      <h2 id={id} className="h4 fw-bold mb-0">
        {title}
      </h2>
      {linkTo && (
        <Link to={linkTo} className="small">
          {linkLabel}
          <i className="bi bi-arrow-right ms-1" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

/**
 * Trang chủ: ô tìm việc nhanh, việc làm mới đăng, ngành nghề, nhà tuyển dụng đang tuyển.
 * Mọi dữ liệu lấy từ API công khai (chỉ tin / đơn vị đã xác minh).
 */
export default function HomePage() {
  useDocumentTitle(vi.common.appTagline);
  const { user } = useAuth();
  const navigate = useNavigate();
  const ids = { q: useId(), province: useId() };
  const [keyword, setKeyword] = useState('');
  const [province, setProvince] = useState('');
  const [meta, setMeta] = useState(null);
  const [jobs, setJobs] = useState(null);
  const [companies, setCompanies] = useState(null);

  useEffect(() => {
    // Lỗi từng phần không chặn cả trang: phần nào lỗi thì ẩn phần đó
    jobApi.getMeta().then(setMeta).catch(() => {});
    jobApi
      .searchJobs({ pageSize: LATEST_JOBS, sort: 'newest' })
      .then(setJobs)
      .catch(() => setJobs({ items: [], total: 0 }));
    companyApi
      .listCompanies({ hiring: '1', pageSize: FEATURED_COMPANIES })
      .then(setCompanies)
      .catch(() => setCompanies({ items: [], total: 0 }));
  }, []);

  const search = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (keyword.trim()) params.set('q', keyword.trim());
    if (province) params.set('tinh', province);
    navigate(`/viec-lam${params.size ? `?${params}` : ''}`);
  };

  const employerCtaTo = user?.role === 'employer' ? '/ntd/tin-tuyen-dung/tao-moi' : user ? null : '/dang-ky?vai-tro=ntd';

  return (
    <>
      <section className="bg-body-tertiary border-bottom">
        <div className="app-container py-5">
          <h1 className="display-6 fw-bold mb-3" style={{ maxWidth: 680 }}>
            {text.heroTitle}
          </h1>
          <p className="lead text-body-secondary mb-4" style={{ maxWidth: 680 }}>
            {text.heroText}
          </p>

          <form className="card shadow-sm" role="search" onSubmit={search} style={{ maxWidth: 860 }}>
            <div className="card-body row g-2 align-items-end">
              <div className="col-12 col-md-6">
                <label htmlFor={ids.q} className="form-label small fw-medium mb-1">
                  {text.keywordLabel}
                </label>
                <input
                  id={ids.q}
                  className="form-control form-control-lg"
                  placeholder={text.keywordPlaceholder}
                  value={keyword}
                  maxLength={100}
                  onChange={(e) => setKeyword(e.target.value)}
                />
              </div>
              <div className="col-12 col-md-3">
                <label htmlFor={ids.province} className="form-label small fw-medium mb-1">
                  {text.provinceLabel}
                </label>
                <select id={ids.province} className="form-select form-select-lg" value={province} onChange={(e) => setProvince(e.target.value)}>
                  <option value="">{text.anyProvince}</option>
                  {(meta?.provinces ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-12 col-md-3 d-grid">
                <button type="submit" className="btn btn-primary btn-lg">
                  <i className="bi bi-search me-2" aria-hidden="true" />
                  {text.search}
                </button>
              </div>
            </div>
          </form>

          <div className="d-flex flex-wrap align-items-center gap-2 mt-3">
            <span className="small text-body-secondary">{text.quickTitle}</span>
            {QUICK_LINKS.map((link) => (
              <Link key={link.key} to={link.to} className="btn btn-sm btn-outline-secondary rounded-pill">
                <i className={`bi ${link.icon} me-1`} aria-hidden="true" />
                {text.quick[link.key]}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="app-container py-5" aria-labelledby="home-jobs-title">
        <SectionTitle id="home-jobs-title" title={text.jobsTitle} linkTo="/viec-lam" linkLabel={text.seeAllJobs} />
        {!jobs && (
          <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-3">
            {Array.from({ length: 3 }, (_, i) => (
              <div className="col" key={i}>
                <JobCard.Skeleton />
              </div>
            ))}
          </div>
        )}
        {jobs && jobs.items.length === 0 && <p className="text-body-secondary">{text.noJobs}</p>}
        {jobs && jobs.items.length > 0 && (
          <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-3">
            {jobs.items.map((job) => (
              <div className="col" key={job.id}>
                <JobCard job={toJobCard(job)} />
              </div>
            ))}
          </div>
        )}
      </section>

      {meta?.industries?.length > 0 && (
        <section className="app-container pb-5" aria-labelledby="home-industries-title">
          <SectionTitle id="home-industries-title" title={text.industriesTitle} />
          <div className="d-flex flex-wrap gap-2">
            {meta.industries.slice(0, TOP_INDUSTRIES).map((industry) => (
              <Link key={industry.id} to={`/viec-lam?nganh=${industry.id}`} className="btn btn-outline-primary rounded-pill">
                {industry.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {companies?.items.length > 0 && (
        <section className="app-container pb-5" aria-labelledby="home-companies-title">
          <SectionTitle
            id="home-companies-title"
            title={text.companiesTitle}
            linkTo="/nha-tuyen-dung"
            linkLabel={text.seeAllCompanies}
          />
          <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-3">
            {companies.items.map((company) => (
              <div className="col" key={company.id}>
                <article className="card h-100 position-relative">
                  <div className="card-body d-flex gap-3 align-items-center">
                    <CompanyLogo company={company} size={48} />
                    <div className="min-w-0">
                      <h3 className="h6 fw-semibold mb-1 text-truncate">
                        <Link to={companyPath(company)} className="text-body text-decoration-none stretched-link">
                          {company.name}
                        </Link>
                      </h3>
                      <div className="d-flex flex-wrap align-items-center gap-2 small text-body-secondary">
                        <VerifiedBadge verifiedAt={company.verifiedAt} />
                        <span className="text-success-emphasis fw-medium">{vi.companies.openJobs(company.openJobs)}</span>
                      </div>
                    </div>
                  </div>
                </article>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="bg-body-tertiary border-top border-bottom" aria-labelledby="home-trust-title">
        <div className="app-container py-5">
          <SectionTitle id="home-trust-title" title={text.trustTitle} />
          <div className="row g-4">
            {text.trust.map((item) => (
              <div className="col-md-4" key={item.title}>
                <i className={`bi ${item.icon} fs-2 text-primary`} aria-hidden="true" />
                <h3 className="h6 fw-semibold mt-2">{item.title}</h3>
                <p className="small text-body-secondary mb-0">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {employerCtaTo && (
        <section className="app-container py-5">
          <div className="card border-primary-subtle">
            <div className="card-body d-flex flex-wrap align-items-center gap-3 p-4">
              <i className="bi bi-shop fs-1 text-primary" aria-hidden="true" />
              <div className="flex-grow-1">
                <h2 className="h5 fw-bold mb-1">{text.employerCtaTitle}</h2>
                <p className="text-body-secondary mb-0">{text.employerCtaText}</p>
              </div>
              <Link to={employerCtaTo} className="btn btn-primary">
                {text.employerCta}
              </Link>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
