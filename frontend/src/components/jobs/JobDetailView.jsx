import { useState } from 'react';
import { Link } from 'react-router-dom';
import vi from '../../i18n/vi';
import { daysUntil, formatDate, formatSalary } from '../../utils/format';
import { summarizeSchedule } from '../../utils/jobText';
import { useCatalog } from '../catalog/catalogCache';
import useLocationLabel from '../catalog/useLocationLabel';
import AppModal from '../common/AppModal';
import VerifiedBadge from '../common/VerifiedBadge';
import WeekGrid from '../common/WeekGrid';
import { getApplyEligibility } from '../../api/applicationsApi';
import useFetch from '../../hooks/useFetch';
import useStudent from '../../hooks/useStudent';
import JobActions from './JobActions';
import RichText, { Highlighted } from './RichText';
import './JobDetailView.css';

const t = vi.publicJob;

function SummaryCard({ icon, label, children }) {
  return (
    <div className="col">
      <div className="card h-100 job-summary-card">
        <div className="card-body p-3">
          <div className="small text-body-secondary mb-1">
            <i className={`bi ${icon} me-1`} aria-hidden="true" />
            {label}
          </div>
          <div className="fw-semibold">{children}</div>
        </div>
      </div>
    </div>
  );
}

function Section({ id, title, children }) {
  return (
    <section id={id} className="job-detail-section" aria-labelledby={id ? `${id}-title` : undefined}>
      <h2 id={id ? `${id}-title` : undefined} className="h5 fw-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Chi tiết một tin tuyển dụng — dùng chung cho trang công khai, xem trước khi soạn tin và Admin kiểm duyệt.
 *
 * @param {object} props
 * @param {object} props.job  Nội dung tin (title, salary*, location {provinceId, districtId, wardId}, workAddress,
 *                            schedules, skills, description, requirements, benefits, applicationDeadline, publishedAt…)
 * @param {{ id?: number, slug?: string, name: string, verifiedAt?: string|null, logoUrl?: string|null, employerType?: string }} props.employer
 * @param {'public'|'preview'|'moderation'} [props.mode='public']
 *        public: có nút hành động; preview / moderation: thay bằng nhãn "Bản xem trước", hiện thêm thông tin liên hệ.
 * @param {string[]} [props.highlight]   Từ khoá cần tô vàng (Admin)
 */
export default function JobDetailView({ job, employer, mode = 'public', highlight = [] }) {
  const [reportOpen, setReportOpen] = useState(false);
  const isPublic = mode === 'public';
  // Sinh viên xem trang công khai: kiểm tra điều kiện ứng tuyển MỘT lần (dùng cho thẻ phải và thanh đáy)
  const { isStudent } = useStudent();
  const checkEligibility = isPublic && isStudent && Boolean(job.id);
  const eligibility = useFetch(() => (checkEligibility ? getApplyEligibility(job.id) : Promise.resolve(null)), [checkEligibility, job.id]);
  const wide = mode !== 'moderation';
  const Title = isPublic ? 'h1' : 'h2';

  const industries = useCatalog('industries');
  const jobTypes = useCatalog('job-types');
  const location = job.location ?? {};
  const fullArea = useLocationLabel(location);
  const shortArea = useLocationLabel({ provinceId: location.provinceId, districtId: location.districtId });

  const industry = industries.items.find((x) => x.id === Number(job.industryId))?.name;
  const jobType = jobTypes.items.find((x) => x.id === Number(job.jobTypeId))?.name;
  const address = [job.workAddress, fullArea].filter(Boolean).join(', ');
  const salary = job.salaryNegotiable ? vi.job.negotiable : formatSalary(job.salaryMin, job.salaryMax, job.salaryUnit);
  const days = daysUntil(job.applicationDeadline);
  const schedules = job.schedules ?? [];
  const required = (job.skills ?? []).filter((s) => s.isRequired);
  const preferred = (job.skills ?? []).filter((s) => !s.isRequired);
  const employerLink = employer?.slug ? `/nha-tuyen-dung/${employer.slug}` : null;
  const hasContact = !isPublic && (job.contactName || job.contactPhone || job.contactEmail);

  let deadlineText = '—';
  if (job.applicationDeadline) {
    if (days === 0) deadlineText = t.lastDay;
    else if (days > 0) deadlineText = t.daysLeft(days);
    else deadlineText = vi.job.expired;
  }

  const scrollToSchedule = (event) => {
    event.preventDefault();
    const target = document.getElementById(`job-schedule-${job.id ?? 'preview'}`);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target?.querySelector('h2')?.focus({ preventScroll: true });
  };

  return (
    <article className={`job-detail ${isPublic ? 'is-public' : ''}`}>
      <div className="row g-4">
        <div className={wide ? 'col-lg-8' : 'col-12'}>
          <header className="mb-3">
            <Title className="h3 fw-bold mb-2">
              {job.title ? (
                <Highlighted text={job.title} keywords={highlight} />
              ) : (
                <span className="text-body-secondary">{vi.jobs.detail.untitled}</span>
              )}
            </Title>
            <div className="d-flex flex-wrap align-items-center gap-2 text-body-secondary">
              <i className="bi bi-building" aria-hidden="true" />
              {employerLink ? (
                <Link to={employerLink} className="fw-semibold">
                  {employer.name}
                </Link>
              ) : (
                <span className="fw-semibold text-body">{employer?.name}</span>
              )}
              <VerifiedBadge verifiedAt={employer?.verifiedAt ?? null} />
              {job.publishedAt && <span className="small">{t.postedAt(formatDate(job.publishedAt))}</span>}
            </div>
            {(industry || jobType) && (
              <div className="d-flex flex-wrap gap-1 mt-2">
                {[industry, jobType].filter(Boolean).map((label) => (
                  <span key={label} className="badge rounded-pill badge-soft badge-soft-neutral">
                    {label}
                  </span>
                ))}
              </div>
            )}
          </header>

          <div className="row row-cols-2 row-cols-md-4 g-2 mb-4">
            <SummaryCard icon="bi-cash-coin" label={t.salary}>
              <span className="text-success-emphasis">{salary}</span>
            </SummaryCard>
            <SummaryCard icon="bi-geo-alt" label={t.area}>
              {shortArea || '—'}
            </SummaryCard>
            <SummaryCard icon="bi-clock" label={t.time}>
              <span className="d-block">{schedules.length ? summarizeSchedule(schedules, vi.weekGrid.daysShort) : '—'}</span>
              {schedules.length > 0 && (
                <a href={`#job-schedule-${job.id ?? 'preview'}`} className="small fw-normal" onClick={scrollToSchedule}>
                  {t.viewSchedule}
                </a>
              )}
            </SummaryCard>
            <SummaryCard icon="bi-hourglass-split" label={t.deadline}>
              <span className={days !== null && days >= 0 && days < 3 ? 'text-danger' : undefined}>{deadlineText}</span>
              {job.applicationDeadline && <span className="d-block small fw-normal text-body-secondary">{formatDate(job.applicationDeadline)}</span>}
            </SummaryCard>
          </div>

          <Section title={t.description}>
            <RichText text={job.description} highlight={highlight} emptyText={vi.jobs.detail.empty} />
          </Section>

          {job.requirements && (
            <Section title={t.requirements}>
              <RichText text={job.requirements} highlight={highlight} />
            </Section>
          )}

          {(job.skills ?? []).length > 0 && (
            <Section title={t.skills}>
              <ul className="list-unstyled d-flex flex-wrap gap-2 mb-2">
                {required.map((skill) => (
                  <li key={skill.id} className="badge rounded-pill text-bg-primary badge-md fw-bold">
                    {skill.name}
                    <span className="visually-hidden"> ({vi.jobs.detail.required})</span>
                  </li>
                ))}
                {preferred.map((skill) => (
                  <li key={skill.id} className="badge rounded-pill border border-primary text-primary-emphasis bg-body badge-md fw-normal">
                    {skill.name}
                    <span className="visually-hidden"> ({vi.jobs.detail.preferred})</span>
                  </li>
                ))}
              </ul>
              <p className="small text-body-secondary mb-0">{t.skillsLegend}</p>
            </Section>
          )}

          {job.benefits && (
            <Section title={t.benefits}>
              <RichText text={job.benefits} highlight={highlight} />
            </Section>
          )}

          <Section id={`job-schedule-${job.id ?? 'preview'}`} title={t.schedule}>
            <WeekGrid mode="view" value={schedules} label={t.schedule} />
            {job.scheduleNote && (
              <p className="mt-2 mb-0">
                <i className="bi bi-info-circle me-1 text-body-secondary" aria-hidden="true" />
                <Highlighted text={job.scheduleNote} keywords={highlight} />
              </p>
            )}
          </Section>

          <Section title={t.location}>
            <p className="mb-1">{address || '—'}</p>
            {address && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer">
                <i className="bi bi-map me-1" aria-hidden="true" />
                {t.openMaps}
                <span className="visually-hidden"> (mở tab mới)</span>
              </a>
            )}
          </Section>

          <Section title={t.headcount}>
            <p className="mb-0">{t.headcountValue(job.headcount ?? 1)}</p>
          </Section>

          {hasContact && (
            <Section title={t.contact}>
              <ul className="list-unstyled mb-0 d-grid gap-1">
                {job.contactName && <li>{job.contactName}</li>}
                {job.contactPhone && <li>{job.contactPhone}</li>}
                {job.contactEmail && <li>{job.contactEmail}</li>}
              </ul>
            </Section>
          )}
        </div>

        <aside className={wide ? 'col-lg-4' : 'col-12'}>
          <div className={wide ? 'job-detail-aside' : undefined}>
            <div className="card mb-3">
              <div className="card-body">
                {isPublic ? (
                  <JobActions job={job} eligibility={eligibility} />
                ) : (
                  <>
                    <span className="badge rounded-pill badge-soft badge-soft-info badge-md">
                      <i className="bi bi-eye" aria-hidden="true" />
                      {t.previewLabel}
                    </span>
                    <p className="small text-body-secondary mt-2 mb-0">{t.previewHint}</p>
                  </>
                )}
              </div>
            </div>

            <section className="card mb-3" aria-labelledby={`job-employer-${job.id ?? 'preview'}`}>
              <div className="card-body">
                <h2 id={`job-employer-${job.id ?? 'preview'}`} className="small text-body-secondary fw-normal mb-2">
                  {t.employerCard}
                </h2>
                <div className="d-flex align-items-center gap-3 mb-2">
                  {employer?.logoUrl ? (
                    <img src={employer.logoUrl} alt="" className="job-detail-logo" />
                  ) : (
                    <span className="job-detail-logo" aria-hidden="true">
                      {(employer?.name ?? '?').trim().charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="fw-semibold">{employer?.name}</div>
                    {employer?.employerType && <div className="small text-body-secondary">{vi.employerTypes[employer.employerType]?.label}</div>}
                    <VerifiedBadge verifiedAt={employer?.verifiedAt ?? null} className="mt-1" />
                  </div>
                </div>
                {employerLink && (
                  <Link to={employerLink} className="small">
                    {t.viewEmployer}
                    <i className="bi bi-arrow-right ms-1" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </section>

            <div className="alert alert-warning small mb-3" role="note">
              <div className="fw-semibold mb-1">
                <i className="bi bi-shield-exclamation me-1" aria-hidden="true" />
                {t.safetyTitle}
              </div>
              <ul className="mb-0 ps-3">
                {t.safetyTips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>

            {isPublic && (
              <button type="button" className="btn btn-link btn-sm text-danger px-0" onClick={() => setReportOpen(true)}>
                <i className="bi bi-flag me-1" aria-hidden="true" />
                {t.report}
              </button>
            )}
          </div>
        </aside>
      </div>

      {isPublic && <JobActions job={job} variant="bar" eligibility={eligibility} />}

      {isPublic && (
        <AppModal
          show={reportOpen}
          title={t.reportTitle}
          onHide={() => setReportOpen(false)}
          footer={
            <button type="button" className="btn btn-secondary" onClick={() => setReportOpen(false)}>
              {vi.common.close}
            </button>
          }
        >
          <p className="mb-0">{t.reportSoon}</p>
        </AppModal>
      )}
    </article>
  );
}
