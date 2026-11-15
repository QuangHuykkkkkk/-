import vi from '../../i18n/vi';
import { daysUntil, formatDate, formatSalary } from '../../utils/format';
import { useCatalog } from '../catalog/catalogCache';
import useLocationLabel from '../catalog/useLocationLabel';
import VerifiedBadge from '../common/VerifiedBadge';
import WeekGrid from '../common/WeekGrid';
import RichText, { Highlighted } from './RichText';
import './JobDetailView.css';

const t = vi.jobs.detail;
const f = vi.jobs.fields;

/**
 * Nội dung chi tiết một tin tuyển dụng — đúng như trang công khai (Bước 4).
 * Dùng chung cho: xem trước khi soạn tin, Admin kiểm duyệt, trang công khai.
 *
 * @param {object} props
 * @param {object} props.job  Nội dung tin (title, salary*, location {provinceId, districtId, wardId}, workAddress,
 *                            schedules, skills, description, requirements, benefits, applicationDeadline, contact*…)
 * @param {{ name: string, verifiedAt?: string|null, logoUrl?: string|null }} props.employer
 * @param {string[]} [props.highlight]   Từ khoá cần tô vàng (Admin)
 * @param {'h1'|'h2'} [props.titleAs='h1']
 */
export default function JobDetailView({ job, employer, highlight = [], titleAs = 'h1' }) {
  const Title = titleAs;
  const industries = useCatalog('industries');
  const jobTypes = useCatalog('job-types');
  const areaLabel = useLocationLabel(job.location ?? {});

  const industry = industries.items.find((x) => x.id === Number(job.industryId))?.name;
  const jobType = jobTypes.items.find((x) => x.id === Number(job.jobTypeId))?.name;
  const address = [job.workAddress, areaLabel].filter(Boolean).join(', ');
  const salary = job.salaryNegotiable ? vi.job.negotiable : formatSalary(job.salaryMin, job.salaryMax, job.salaryUnit);
  const days = daysUntil(job.applicationDeadline);
  const deadline = job.applicationDeadline
    ? `${formatDate(job.applicationDeadline)}${days !== null && days >= 0 ? ` · ${days === 0 ? vi.job.lastDay : vi.job.daysLeft(days)}` : ''}`
    : '—';
  const required = (job.skills ?? []).filter((s) => s.isRequired);
  const preferred = (job.skills ?? []).filter((s) => !s.isRequired);

  return (
    <article className="job-detail">
      <header className="mb-4">
        <Title className="h3 fw-bold mb-3">
          {job.title ? <Highlighted text={job.title} keywords={highlight} /> : <span className="text-body-secondary">{t.untitled}</span>}
        </Title>
        <div className="d-flex align-items-center gap-3">
          {employer?.logoUrl ? (
            <img src={employer.logoUrl} alt="" className="job-detail-logo" />
          ) : (
            <span className="job-detail-logo" aria-hidden="true">
              <i className="bi bi-shop" />
            </span>
          )}
          <div>
            <div className="small text-body-secondary">{t.postedBy}</div>
            <div className="fw-semibold d-flex flex-wrap align-items-center gap-2">
              {employer?.name}
              <VerifiedBadge verifiedAt={employer?.verifiedAt ?? null} />
            </div>
          </div>
        </div>
      </header>

      <dl className="job-detail-facts mb-4">
        <div className="job-detail-fact">
          <dt>
            <i className="bi bi-cash-coin me-1" aria-hidden="true" />
            {t.salary}
          </dt>
          <dd className="text-success-emphasis">{salary}</dd>
          {job.salaryNote && (
            <dd className="small fw-normal text-body-secondary mt-1">
              <Highlighted text={job.salaryNote} keywords={highlight} />
            </dd>
          )}
        </div>
        <div className="job-detail-fact">
          <dt>
            <i className="bi bi-geo-alt me-1" aria-hidden="true" />
            {t.location}
          </dt>
          <dd>{address || '—'}</dd>
        </div>
        <div className="job-detail-fact">
          <dt>
            <i className="bi bi-hourglass-split me-1" aria-hidden="true" />
            {t.deadline}
          </dt>
          <dd>{deadline}</dd>
        </div>
        <div className="job-detail-fact">
          <dt>
            <i className="bi bi-people me-1" aria-hidden="true" />
            {t.headcount}
          </dt>
          <dd>{t.headcountValue(job.headcount ?? 1)}</dd>
        </div>
        {(industry || jobType) && (
          <div className="job-detail-fact">
            <dt>
              <i className="bi bi-briefcase me-1" aria-hidden="true" />
              {t.industry}
              {jobType && ` · ${t.jobType}`}
            </dt>
            <dd>{[industry, jobType].filter(Boolean).join(' · ')}</dd>
          </div>
        )}
      </dl>

      <section className="job-detail-section">
        <h2 className="h5 fw-bold">{f.description}</h2>
        <RichText text={job.description} highlight={highlight} emptyText={t.empty} />
      </section>

      {job.requirements && (
        <section className="job-detail-section">
          <h2 className="h5 fw-bold">{f.requirements}</h2>
          <RichText text={job.requirements} highlight={highlight} />
        </section>
      )}

      {job.benefits && (
        <section className="job-detail-section">
          <h2 className="h5 fw-bold">{f.benefits}</h2>
          <RichText text={job.benefits} highlight={highlight} />
        </section>
      )}

      {(job.skills ?? []).length > 0 && (
        <section className="job-detail-section">
          <h2 className="h5 fw-bold">{t.skills}</h2>
          {[
            [t.required, required, 'info'],
            [t.preferred, preferred, 'neutral'],
          ].map(([label, list, tone]) =>
            list.length ? (
              <div key={label} className="mb-2">
                <span className="small text-body-secondary me-2">{label}:</span>
                {list.map((skill) => (
                  <span key={skill.id} className={`badge rounded-pill badge-soft badge-soft-${tone} badge-md me-1 mb-1`}>
                    {skill.name}
                  </span>
                ))}
              </div>
            ) : null,
          )}
        </section>
      )}

      <section className="job-detail-section">
        <h2 className="h5 fw-bold">{t.schedule}</h2>
        {job.scheduleNote && (
          <p>
            <Highlighted text={job.scheduleNote} keywords={highlight} />
          </p>
        )}
        <WeekGrid mode="view" value={job.schedules ?? []} label={t.schedule} />
      </section>

      <section className="job-detail-section">
        <h2 className="h5 fw-bold">{t.contact}</h2>
        <ul className="list-unstyled mb-0 d-grid gap-1">
          {job.contactName && (
            <li>
              <i className="bi bi-person me-2 text-body-secondary" aria-hidden="true" />
              {job.contactName}
            </li>
          )}
          {job.contactPhone && (
            <li>
              <i className="bi bi-telephone me-2 text-body-secondary" aria-hidden="true" />
              <a href={`tel:${job.contactPhone}`}>{job.contactPhone}</a>
            </li>
          )}
          {job.contactEmail && (
            <li>
              <i className="bi bi-envelope me-2 text-body-secondary" aria-hidden="true" />
              <a href={`mailto:${job.contactEmail}`}>{job.contactEmail}</a>
            </li>
          )}
        </ul>
      </section>
    </article>
  );
}
