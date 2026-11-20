import { useId, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getHome } from '../api/publicApi';
import { useCatalog } from '../components/catalog/catalogCache';
import JobCard from '../components/common/JobCard';
import ConnectedJobCard from '../components/jobs/ConnectedJobCard';
import usePendingSave from '../hooks/usePendingSave';
import VerifiedBadge from '../components/common/VerifiedBadge';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useFetch from '../hooks/useFetch';
import useMetaDescription from '../hooks/useMetaDescription';
import vi from '../i18n/vi';
import { distanceKm, EMPTY_FILTERS, toSearchParams } from '../utils/jobSearch';
import './HomePage.css';

const t = vi.home;
const numberFormatter = new Intl.NumberFormat('vi-VN');

const searchUrl = (patch) => `/viec-lam?${toSearchParams({ ...EMPTY_FILTERS, ...patch }).toString()}`;

function SectionHeader({ id, title, action }) {
  return (
    <div className="d-flex align-items-baseline gap-2 mb-3">
      <h2 id={id} className="h4 fw-bold mb-0 me-auto">
        {title}
      </h2>
      {action}
    </div>
  );
}

function JobsError({ onRetry }) {
  return (
    <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
      <span className="me-auto">{t.loadError}</span>
      <button type="button" className="btn btn-sm btn-outline-danger" onClick={onRetry}>
        {vi.common.retry}
      </button>
    </div>
  );
}

/** Hero: tiêu đề + ô tìm kiếm 3 trường + chip lọc nhanh */
function Hero() {
  const navigate = useNavigate();
  const baseId = useId();
  const provinces = useCatalog('locations');
  const industries = useCatalog('industries');
  const [keyword, setKeyword] = useState('');
  const [province, setProvince] = useState('');
  const [industry, setIndustry] = useState('');
  const [locating, setLocating] = useState(false);

  const leafIndustries = useMemo(() => {
    const parentIds = new Set(industries.items.map((x) => x.parentId).filter(Boolean));
    return industries.items.filter((x) => !parentIds.has(x.id));
  }, [industries.items]);

  const submit = (event) => {
    event.preventDefault();
    navigate(
      searchUrl({
        q: keyword.trim(),
        province: province ? Number(province) : null,
        industries: industry ? [Number(industry)] : [],
      }),
    );
  };

  /** Gần tôi: lấy vị trí, chọn tỉnh/thành gần nhất; người dùng từ chối thì bỏ qua */
  const nearMe = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        const here = { lat: coords.latitude, lng: coords.longitude };
        const nearest = provinces.items
          .filter((p) => typeof p.lat === 'number')
          .sort((a, b) => distanceKm(here, a) - distanceKm(here, b))[0];
        navigate(searchUrl({ province: nearest?.id ?? null }));
      },
      () => setLocating(false),
      { timeout: 10000, maximumAge: 600000 },
    );
  };

  return (
    <section className="home-hero" aria-labelledby="home-hero-title">
      <div className="app-container py-5">
        <h1 id="home-hero-title" className="display-6 fw-bold mb-2">
          {t.heroTitle}
        </h1>
        <p className="lead mb-4 home-hero-text">{t.heroText}</p>

        <form role="search" aria-label={t.searchLabel} className="card shadow-sm home-search" onSubmit={submit}>
          <div className="card-body row g-2 align-items-end">
            <div className="col-lg-5">
              <label htmlFor={`${baseId}-q`} className="form-label small fw-medium">
                {t.keyword}
              </label>
              <input
                id={`${baseId}-q`}
                type="search"
                className="form-control form-control-lg"
                placeholder={t.keywordPlaceholder}
                value={keyword}
                maxLength={100}
                onChange={(e) => setKeyword(e.target.value)}
              />
            </div>
            <div className="col-sm-6 col-lg-3">
              <label htmlFor={`${baseId}-area`} className="form-label small fw-medium">
                {t.area}
              </label>
              <select id={`${baseId}-area`} className="form-select form-select-lg" value={province} onChange={(e) => setProvince(e.target.value)}>
                <option value="">{t.allAreas}</option>
                {provinces.items.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-sm-6 col-lg-2">
              <label htmlFor={`${baseId}-ind`} className="form-label small fw-medium">
                {t.industry}
              </label>
              <select id={`${baseId}-ind`} className="form-select form-select-lg" value={industry} onChange={(e) => setIndustry(e.target.value)}>
                <option value="">{t.allIndustries}</option>
                {leafIndustries.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-lg-2 d-grid">
              <button type="submit" className="btn btn-primary btn-lg">
                <i className="bi bi-search me-1" aria-hidden="true" />
                {t.search}
              </button>
            </div>
          </div>
        </form>

        <div className="d-flex flex-wrap align-items-center gap-2 mt-3" role="group" aria-label={t.quickLabel}>
          <Link to={searchUrl({ slots: ['toi'] })} className="btn btn-light btn-sm rounded-pill">
            <i className="bi bi-moon-stars me-1" aria-hidden="true" />
            {t.quick.evening}
          </Link>
          <Link to={searchUrl({ slots: ['cuoi-tuan'] })} className="btn btn-light btn-sm rounded-pill">
            <i className="bi bi-calendar-heart me-1" aria-hidden="true" />
            {t.quick.weekend}
          </Link>
          <button type="button" className="btn btn-light btn-sm rounded-pill" onClick={nearMe} disabled={locating}>
            {locating ? (
              <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
            ) : (
              <i className="bi bi-geo-alt me-1" aria-hidden="true" />
            )}
            {locating ? t.locating : t.quick.nearMe}
          </button>
        </div>
      </div>
    </section>
  );
}

/** Trang chủ "/" */
export default function HomePage() {
  usePendingSave();
  useDocumentTitle(vi.common.appTagline);
  useMetaDescription(t.heroText);
  const home = useFetch(getHome, []);
  const data = home.data;

  const skeletonCards = (n) =>
    Array.from({ length: n }, (_, i) => (
      <div className="col" key={i}>
        <JobCard.Skeleton />
      </div>
    ));

  return (
    <>
      <Hero />

      {(home.error || !data || data.featured.length > 0) && (
        <section className="app-container pt-5" aria-labelledby="home-featured-title">
          <SectionHeader id="home-featured-title" title={t.featuredTitle} />
          {home.error ? (
            <JobsError onRetry={home.reload} />
          ) : (
            <>
              <div className="row row-cols-lg-4 g-3 home-scroll-row" tabIndex={0} aria-label={t.scrollHint}>
                {data ? data.featured.map((job) => (
                  <div className="col" key={job.id}>
                    <ConnectedJobCard job={job} />
                  </div>
                )) : skeletonCards(4)}
              </div>
            </>
          )}
        </section>
      )}

      <section className="app-container pt-5" aria-labelledby="home-latest-title">
        <SectionHeader
          id="home-latest-title"
          title={t.latestTitle}
          action={
            <Link to="/viec-lam" className="fw-medium">
              {t.seeAll}
              <i className="bi bi-arrow-right ms-1" aria-hidden="true" />
            </Link>
          }
        />
        {home.error && <JobsError onRetry={home.reload} />}
        {!home.error && data && data.latest.length === 0 && <p className="text-body-secondary">{t.emptyJobs}</p>}
        {!home.error && (
          <div className="row row-cols-1 row-cols-md-2 row-cols-lg-4 g-3">
            {data ? data.latest.map((job) => (
              <div className="col" key={job.id}>
                <ConnectedJobCard job={job} />
              </div>
            )) : skeletonCards(8)}
          </div>
        )}
        <div className="text-center mt-4">
          <Link to="/viec-lam" className="btn btn-outline-primary">
            {t.seeAll}
          </Link>
        </div>
      </section>

      {data?.verifiedEmployers?.length > 0 && (
        <section className="app-container pt-5" aria-labelledby="home-employers-title">
          <SectionHeader id="home-employers-title" title={t.employersTitle} />
          <ul className="list-unstyled d-flex gap-3 home-employers mb-0">
            {data.verifiedEmployers.map((employer) => (
              <li key={employer.id}>
                <Link to={`/nha-tuyen-dung/${employer.slug}`} className="card h-100 text-decoration-none home-employer">
                  <div className="card-body text-center">
                    {employer.logoUrl ? (
                      <img src={employer.logoUrl} alt="" className="home-employer-logo" />
                    ) : (
                      <span className="home-employer-logo" aria-hidden="true">
                        {employer.name.trim().charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="fw-semibold small mt-2 text-body">{employer.name}</div>
                    <div className="small text-body-secondary">{t.employerJobs(employer.jobCount)}</div>
                    <VerifiedBadge verifiedAt={employer.verifiedAt} className="mt-1" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="app-container pt-5" aria-labelledby="home-steps-title">
        <SectionHeader id="home-steps-title" title={t.stepsTitle} />
        <ol className="row row-cols-1 row-cols-md-3 g-3 list-unstyled mb-0">
          {t.steps.map((step, index) => (
            <li className="col" key={step.title}>
              <div className="card h-100">
                <div className="card-body">
                  <div className="home-step-number" aria-hidden="true">
                    {index + 1}
                  </div>
                  <h3 className="h6 fw-bold mt-3">
                    <i className={`bi ${step.icon} me-2 text-primary`} aria-hidden="true" />
                    {step.title}
                  </h3>
                  <p className="text-body-secondary mb-0">{step.text}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="app-container pt-5" aria-label={`${t.forStudentsTitle}, ${t.forEmployersTitle}`}>
        <div className="row g-3">
          <div className="col-md-6">
            <div className="card h-100 border-primary-subtle bg-primary-subtle">
              <div className="card-body">
                <h2 className="h5 fw-bold">
                  <i className="bi bi-mortarboard me-2" aria-hidden="true" />
                  {t.forStudentsTitle}
                </h2>
                <ul className="mb-3">
                  {t.forStudents.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <Link to="/viec-lam" className="btn btn-primary">
                  {vi.nav.findJobs}
                </Link>
              </div>
            </div>
          </div>
          <div className="col-md-6">
            <div className="card h-100 border-success-subtle bg-success-subtle">
              <div className="card-body">
                <h2 className="h5 fw-bold">
                  <i className="bi bi-building me-2" aria-hidden="true" />
                  {t.forEmployersTitle}
                </h2>
                <ul className="mb-3">
                  {t.forEmployers.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <Link to="/danh-cho-nha-tuyen-dung" className="btn btn-success">
                  {t.forEmployersCta}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Số liệu thật từ API; API lỗi thì ẩn cả khối, không hiện số giả */}
      {data?.stats && (
        <section className="app-container py-5" aria-labelledby="home-stats-title">
          <h2 id="home-stats-title" className="visually-hidden">
            {t.statsTitle}
          </h2>
          <dl className="row row-cols-2 g-3 text-center mb-0">
            {['openJobs', 'verifiedEmployers'].map((key) => (
              <div className="col" key={key}>
                <div className="card h-100">
                  <div className="card-body d-flex flex-column-reverse">
                    <dt className="fw-normal text-body-secondary">{t.stats[key]}</dt>
                    <dd className="display-6 fw-bold text-primary mb-0">{numberFormatter.format(data.stats[key])}</dd>
                  </div>
                </div>
              </div>
            ))}
          </dl>
        </section>
      )}
      {!data?.stats && <div className="pb-5" />}
    </>
  );
}
