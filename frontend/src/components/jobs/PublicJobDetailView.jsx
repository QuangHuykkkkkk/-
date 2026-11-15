import vi from '../../i18n/vi';
import { formatDate } from '../../utils/format';
import { Link } from 'react-router-dom';
import { companyPath, jobSalaryText, weeklyHours } from '../../utils/jobFormat';
import VerifiedBadge from '../common/VerifiedBadge';
import WeekGrid from '../common/WeekGrid';

const t = vi.jobBoard;

/** Đoạn văn nhiều dòng — mỗi dòng bắt đầu bằng "-", "•", "+" thành gạch đầu dòng */
function RichText({ text }) {
  if (!text) return null;
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const bullet = /^[-•+*]\s*/;
  if (lines.every((l) => bullet.test(l))) {
    return (
      <ul className="mb-0">
        {lines.map((line, i) => (
          <li key={i}>{line.replace(bullet, '')}</li>
        ))}
      </ul>
    );
  }
  return (
    <div className="mb-0" style={{ whiteSpace: 'pre-line' }}>
      {text}
    </div>
  );
}

function Fact({ icon, label, children }) {
  return (
    <div className="d-flex gap-2">
      <i className={`bi ${icon} text-primary fs-5`} aria-hidden="true" />
      <div>
        <div className="small text-body-secondary">{label}</div>
        <div className="fw-semibold">{children}</div>
      </div>
    </div>
  );
}

/**
 * Nội dung chi tiết một tin tuyển dụng (dùng chung: trang công khai, xem trước của NTD, admin).
 * @param {object} props
 * @param {object} props.job        Dữ liệu chi tiết từ API (hoặc dữ liệu form khi xem trước)
 * @param {React.ReactNode} [props.aside]  Nội dung cột phải phía trên thông tin NTD (nút ứng tuyển, thao tác…)
 */
export default function PublicJobDetailView({ job, aside }) {
  const hours = weeklyHours(job.schedules);
  const location = [job.address, job.province].filter(Boolean).join(', ');

  return (
    <div className="row g-4">
      <div className="col-lg-8">
        <section className="card mb-4">
          <div className="card-body">
            <div className="row row-cols-1 row-cols-sm-2 g-3">
              <div className="col">
                <Fact icon="bi-cash-coin" label={t.detail.salary}>
                  {jobSalaryText(job)}
                  {job.salaryType && job.salaryType !== 'negotiable' && (
                    <span className="fw-normal text-body-secondary small"> · {t.salaryTypes[job.salaryType]}</span>
                  )}
                </Fact>
              </div>
              <div className="col">
                <Fact icon="bi-geo-alt" label={t.detail.location}>
                  {location || '—'}
                  <div className="fw-normal small text-body-secondary">{t.workArrangements[job.workArrangement]}</div>
                </Fact>
              </div>
              <div className="col">
                <Fact icon="bi-people" label={t.fields.vacancies}>
                  {t.detail.vacancies(job.vacancies ?? 1)}
                </Fact>
              </div>
              <div className="col">
                <Fact icon="bi-calendar-x" label={t.detail.deadline}>
                  {job.deadline || job.deadlineDate ? formatDate(job.deadline ?? job.deadlineDate) : '—'}
                </Fact>
              </div>
              {job.industry?.name && (
                <div className="col">
                  <Fact icon="bi-briefcase" label={t.detail.industry}>
                    {job.industry.name}
                  </Fact>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="card mb-4">
          <div className="card-body">
            <h2 className="h5 fw-semibold mb-3">{t.detail.schedule}</h2>
            {job.isScheduleFlexible ? (
              <p className="mb-0">
                <i className="bi bi-clock me-2" aria-hidden="true" />
                {t.fields.flexible}
              </p>
            ) : (
              <>
                <p className="small text-body-secondary">
                  {job.scheduleSummary} {hours > 0 && `· ${t.hints.weeklyHours(Math.round(hours * 10) / 10)}`}
                </p>
                <WeekGrid mode="view" value={job.schedules ?? []} />
              </>
            )}
          </div>
        </section>

        <section className="card mb-4">
          <div className="card-body">
            <h2 className="h5 fw-semibold mb-2">{t.detail.description}</h2>
            <RichText text={job.description} />
            {job.requirements && (
              <>
                <h2 className="h5 fw-semibold mt-4 mb-2">{t.detail.requirements}</h2>
                <RichText text={job.requirements} />
              </>
            )}
            {job.benefits && (
              <>
                <h2 className="h5 fw-semibold mt-4 mb-2">{t.detail.benefits}</h2>
                <RichText text={job.benefits} />
              </>
            )}
            {job.skills?.length > 0 && (
              <>
                <h2 className="h5 fw-semibold mt-4 mb-2">{t.detail.skills}</h2>
                <div className="d-flex flex-wrap gap-2">
                  {job.skills.map((skill) => (
                    <span
                      key={skill.skillId}
                      className={`badge rounded-pill badge-soft ${skill.isRequired ? 'badge-soft-info' : 'badge-soft-neutral'}`}
                    >
                      {skill.name}
                      <span className="fw-normal ms-1">· {skill.isRequired ? t.skillRequired : t.skillPreferred}</span>
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      <div className="col-lg-4">
        {aside}
        {job.employer && (
          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold text-body-secondary text-uppercase small mb-2">{t.detail.employer}</h2>
              <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                <span className="fw-semibold fs-5">{job.employer.name}</span>
                <VerifiedBadge verifiedAt={job.employer.verifiedAt} />
              </div>
              {job.employer.address && (
                <div className="small mb-1">
                  <i className="bi bi-geo-alt me-1" aria-hidden="true" />
                  {job.employer.address}
                </div>
              )}
              {job.employer.size && (
                <div className="small mb-1">
                  <i className="bi bi-people me-1" aria-hidden="true" />
                  {t.detail.size}: {job.employer.size}
                </div>
              )}
              {job.employer.website && (
                <div className="small mb-1">
                  <i className="bi bi-globe me-1" aria-hidden="true" />
                  <a href={job.employer.website} target="_blank" rel="noreferrer nofollow">
                    {job.employer.website}
                  </a>
                </div>
              )}
              {job.employer.description && <p className="small text-body-secondary mt-2 mb-0">{job.employer.description}</p>}
              {job.employer.verifiedAt && (
                <Link to={companyPath(job.employer)} className="btn btn-sm btn-outline-primary mt-3">
                  <i className="bi bi-building me-1" aria-hidden="true" />
                  {vi.companies.viewCompany}
                </Link>
              )}
            </div>
          </section>
        )}
        <section className="card border-warning-subtle bg-warning-subtle mb-4">
          <div className="card-body small">
            <div className="fw-semibold mb-1">
              <i className="bi bi-shield-exclamation me-1" aria-hidden="true" />
              {t.detail.safetyTitle}
            </div>
            {t.detail.safety}
          </div>
        </section>
      </div>
    </div>
  );
}
