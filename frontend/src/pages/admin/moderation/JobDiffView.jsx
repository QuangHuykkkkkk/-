import { useCatalog } from '../../../components/catalog/catalogCache';
import useLocationLabel from '../../../components/catalog/useLocationLabel';
import RichText, { Highlighted } from '../../../components/jobs/RichText';
import vi from '../../../i18n/vi';
import { formatDate, formatSalary } from '../../../utils/format';
import { scheduleText } from '../../../utils/jobText';
import { DIFF_LABELS } from './moderationConfig';

const t = vi.moderation;
const MULTILINE = ['description', 'requirements', 'benefits'];

function LocationText({ job }) {
  const area = useLocationLabel(job.location ?? {});
  return [job.workAddress, area].filter(Boolean).join(', ') || '—';
}

/** Giá trị dạng chữ của một nhóm trường */
function FieldValue({ field, job, catalogs, highlight }) {
  switch (field) {
    case 'industryId':
      return catalogs.industries.items.find((x) => x.id === Number(job.industryId))?.name ?? '—';
    case 'jobTypeId':
      return catalogs.jobTypes.items.find((x) => x.id === Number(job.jobTypeId))?.name ?? '—';
    case 'skills':
      return (job.skills ?? []).length
        ? job.skills.map((s) => `${s.name} (${s.isRequired ? vi.jobs.detail.required : vi.jobs.detail.preferred})`).join(', ')
        : '—';
    case 'salary': {
      const text = job.salaryNegotiable ? vi.job.negotiable : formatSalary(job.salaryMin, job.salaryMax, job.salaryUnit);
      return (
        <>
          {text}
          {job.salaryNote && (
            <>
              {' · '}
              <Highlighted text={job.salaryNote} keywords={highlight} />
            </>
          )}
        </>
      );
    }
    case 'location':
      return <LocationText job={job} />;
    case 'schedules':
      return scheduleText(job.schedules ?? [], vi.weekGrid.daysShort) || '—';
    case 'applicationDeadline':
      return job.applicationDeadline ? formatDate(job.applicationDeadline) : '—';
    case 'contact':
      return [job.contactName, job.contactPhone, job.contactEmail].filter(Boolean).join(' · ') || '—';
    default:
      if (MULTILINE.includes(field)) return <RichText text={job[field] ?? ''} highlight={highlight} emptyText="—" />;
      return job[field] ? <Highlighted text={String(job[field])} keywords={highlight} /> : '—';
  }
}

/**
 * "Chỉ phần thay đổi": mỗi nhóm thay đổi hiện bản cũ (gạch ngang, nền đỏ) ở trên, bản mới (nền xanh) ở dưới.
 * @param {object} props
 * @param {object} props.before     Bản đang công khai
 * @param {object} props.after      Bản sửa chờ duyệt
 * @param {string[]} props.changed  Các nhóm thay đổi
 * @param {string[]} [props.highlight]
 */
export default function JobDiffView({ before, after, changed, highlight = [] }) {
  const catalogs = { industries: useCatalog('industries'), jobTypes: useCatalog('job-types') };

  if (!changed.length) return <p className="text-body-secondary mb-0">{t.noChanges}</p>;

  return (
    <div className="d-grid gap-3">
      {changed.map((field) => (
        <section key={field} aria-label={DIFF_LABELS[field] ?? field}>
          <h3 className="h6 fw-bold mb-2">{DIFF_LABELS[field] ?? field}</h3>
          <div className="diff-block diff-old">
            <span className="visually-hidden">{t.before}: </span>
            <span className="diff-tag" aria-hidden="true">
              {t.before}
            </span>
            <del>
              <FieldValue field={field} job={before} catalogs={catalogs} highlight={[]} />
            </del>
          </div>
          <div className="diff-block diff-new">
            <span className="visually-hidden">{t.after}: </span>
            <span className="diff-tag" aria-hidden="true">
              {t.after}
            </span>
            <ins>
              <FieldValue field={field} job={after} catalogs={catalogs} highlight={highlight} />
            </ins>
          </div>
        </section>
      ))}
    </div>
  );
}
