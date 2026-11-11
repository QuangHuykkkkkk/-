import { Link } from 'react-router-dom';
import { getEmployerOverview } from '../../api/employerApi';
import PageHeader from '../../components/common/PageHeader';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import vi from '../../i18n/vi';

const t = vi.employerOverview;

const BANNER = {
  not_submitted: { className: 'alert-primary', icon: 'bi-shield-exclamation', action: t.startVerification },
  pending: { className: 'alert-info', icon: 'bi-hourglass-split' },
  needs_more_info: { className: 'alert-warning', icon: 'bi-exclamation-triangle-fill', action: t.reviewAndFix },
  rejected: { className: 'alert-danger', icon: 'bi-x-octagon-fill', action: t.reviewAndFix },
};

const STATS = [
  { key: 'open', icon: 'bi-broadcast', tone: 'success' },
  { key: 'pending_review', icon: 'bi-hourglass-split', tone: 'info' },
  { key: 'changes_requested', icon: 'bi-exclamation-triangle', tone: 'warning' },
];

/** /ntd — Tổng quan (bản đầu) */
export default function EmployerOverviewPage() {
  const { user } = useAuth();
  const name = user?.displayName || user?.email;
  useDocumentTitle(t.title);
  const { data, loading, error, reload } = useFetch(getEmployerOverview, []);

  const header = <PageHeader title={t.hello(name)} />;

  if (error && !data) {
    return (
      <>
        {header}
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <span className="flex-grow-1">{t.loadError}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
            {vi.common.retry}
          </button>
        </div>
      </>
    );
  }

  if (loading && !data) {
    return (
      <>
        {header}
        <div className="placeholder-glow" aria-busy="true">
          <span className="placeholder col-12 placeholder-lg mb-4 d-block" style={{ height: 56 }} />
          <div className="row g-3">
            {[1, 2, 3].map((n) => (
              <div className="col-md-4" key={n}>
                <span className="placeholder col-12 d-block" style={{ height: 96 }} />
              </div>
            ))}
          </div>
        </div>
      </>
    );
  }

  const banner = BANNER[data.verificationStatus];
  const steps = [
    { label: t.checklist[0], done: data.profileComplete, to: '/ntd/ho-so' },
    { label: t.checklist[1], done: ['pending', 'verified'].includes(data.verificationStatus), to: '/ntd/xac-minh' },
    { label: t.checklist[2], done: data.firstJobPosted, to: '/ntd/tin-tuyen-dung' },
  ];

  return (
    <>
      {header}

      {banner && (
        <div className={`alert ${banner.className} d-flex flex-wrap align-items-center gap-3`} role="status">
          <i className={`bi ${banner.icon} fs-4`} aria-hidden="true" />
          <span className="flex-grow-1">{t.banner[data.verificationStatus]}</span>
          {banner.action && (
            <Link to="/ntd/xac-minh" className="btn btn-sm btn-light border">
              {banner.action}
            </Link>
          )}
        </div>
      )}

      <div className="row g-4">
        <div className="col-lg-5">
          <section className="card h-100">
            <div className="card-header bg-body">
              <h2 className="h6 fw-bold mb-0">{t.checklistTitle}</h2>
            </div>
            <ol className="list-group list-group-flush list-group-numbered">
              {steps.map((step) => (
                <li key={step.to} className="list-group-item list-group-item-action d-flex align-items-center gap-2 position-relative">
                  <Link to={step.to} className={`stretched-link text-decoration-none flex-grow-1 ${step.done ? 'text-body-secondary' : 'text-body fw-medium'}`}>
                    {step.label}
                  </Link>
                  {step.done ? (
                    <i className="bi bi-check-circle-fill text-success fs-5" role="img" aria-label={t.done} />
                  ) : (
                    <i className="bi bi-circle text-body-tertiary fs-5" role="img" aria-label={t.notDone} />
                  )}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="col-lg-7">
          <h2 className="h6 fw-bold mb-3">{t.statsTitle}</h2>
          <div className="row row-cols-1 row-cols-sm-3 g-3">
            {STATS.map((stat) => (
              <div className="col" key={stat.key}>
                <Link
                  to={`/ntd/tin-tuyen-dung?trang_thai=${stat.key}`}
                  className="card h-100 text-decoration-none text-body stat-card"
                  aria-label={`${t.viewList(t.stats[stat.key])}: ${data.jobCounts[stat.key]}`}
                >
                  <div className="card-body">
                    <span className={`badge rounded-pill badge-soft badge-soft-${stat.tone} mb-2`}>
                      <i className={`bi ${stat.icon}`} aria-hidden="true" />
                    </span>
                    <div className="display-6 fw-bold">{data.jobCounts[stat.key]}</div>
                    <div className="small text-body-secondary">{t.stats[stat.key]}</div>
                  </div>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
