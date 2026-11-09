import { useState } from 'react';
import { Link } from 'react-router-dom';
import JobCard from '../components/common/JobCard';
import WeekGrid from '../components/common/WeekGrid';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import vi from '../i18n/vi';
import { DEMO_AVAILABILITY, DEMO_JOBS } from '../mocks/demoData';

const text = vi.home;

/** Trang chủ tạm (Đợt 0): JobCard dữ liệu giả + WeekGrid chế độ xem. */
export default function HomePage() {
  useDocumentTitle(vi.common.appTagline);
  const { user } = useAuth();
  const [savedIds, setSavedIds] = useState(() => DEMO_JOBS.filter((d) => d.saved).map((d) => d.job.id));

  const toggleSave = (job) =>
    setSavedIds((ids) => (ids.includes(job.id) ? ids.filter((id) => id !== job.id) : [...ids, job.id]));

  return (
    <>
      <section className="bg-body-tertiary border-bottom">
        <div className="app-container py-5">
          <h1 className="display-6 fw-bold mb-3" style={{ maxWidth: 640 }}>
            {text.heroTitle}
          </h1>
          <p className="lead text-body-secondary mb-4" style={{ maxWidth: 640 }}>
            {text.heroText}
          </p>
          <div className="d-flex flex-wrap gap-2">
            <Link to="/viec-lam" className="btn btn-primary btn-lg">
              <i className="bi bi-search me-2" aria-hidden="true" />
              {vi.nav.findJobs}
            </Link>
            {!user && (
              <Link to="/dang-ky" className="btn btn-outline-primary btn-lg">
                {vi.common.register}
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="app-container py-5" aria-labelledby="home-jobs-title">
        <h2 id="home-jobs-title" className="h4 fw-bold mb-3">
          {text.jobsTitle}
        </h2>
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
        </div>
      </section>

      <section className="app-container pb-5" aria-labelledby="home-schedule-title">
        <h2 id="home-schedule-title" className="h4 fw-bold mb-2">
          {text.scheduleTitle}
        </h2>
        <p className="text-body-secondary">{text.scheduleText}</p>
        <WeekGrid mode="view" value={DEMO_AVAILABILITY} label={text.scheduleTitle} />
      </section>
    </>
  );
}
