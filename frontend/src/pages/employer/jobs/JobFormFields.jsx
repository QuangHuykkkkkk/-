import IndustrySelect from '../../../components/catalog/IndustrySelect';
import JobTypeChecklist from '../../../components/catalog/JobTypeChecklist';
import LocationPicker from '../../../components/catalog/LocationPicker';
import SkillPicker from '../../../components/catalog/SkillPicker';
import useLocationLabel from '../../../components/catalog/useLocationLabel';
import AutoTextarea from '../../../components/common/AutoTextarea';
import MoneyInput from '../../../components/common/MoneyInput';
import WeekGrid from '../../../components/common/WeekGrid';
import { JOB_CONFIG } from '../../../config';
import vi from '../../../i18n/vi';
import { formatSalary } from '../../../utils/format';
import { isoDatePlus } from '../../../utils/validators';
import { employerHasAddress, JOB_GROUPS, SALARY_UNITS } from './jobForm';

const f = vi.jobs.fields;
const fieldId = (name) => `job-field-${name}`;

/** Card của một nhóm form */
function Section({ group, flagged, children }) {
  return (
    <section id={`job-${group.id}`} className={`card job-section mb-3 ${flagged ? 'border-warning border-2' : ''}`} aria-labelledby={`job-${group.id}-title`}>
      <div className="card-header bg-body d-flex align-items-center gap-2">
        <h2 id={`job-${group.id}-title`} className="h6 fw-bold mb-0" tabIndex={-1}>
          {group.label}
        </h2>
        {flagged && <span className="badge rounded-pill badge-soft badge-soft-warning">{vi.jobEditor.needsFix}</span>}
      </div>
      <div className="card-body d-grid gap-3">{children}</div>
    </section>
  );
}

const Label = ({ name, text, required, extra }) => (
  <label htmlFor={fieldId(name)} className="form-label fw-medium d-flex flex-wrap align-items-center gap-2">
    <span>
      {text}
      {required && <span className="text-danger" aria-hidden="true"> *</span>}
    </span>
    {extra}
  </label>
);

const Feedback = ({ name, message }) =>
  message ? (
    <div id={`${fieldId(name)}-error`} className="invalid-feedback d-block" role="alert">
      {message}
    </div>
  ) : null;

/**
 * Các nhóm của form tin tuyển dụng.
 *
 * @param {object} props
 * @param {object} props.values
 * @param {(field: string, value: any) => void} props.setField
 * @param {(field: string) => string} props.errorOf      Lỗi đang hiển thị của trường
 * @param {(field: string) => void} props.touch
 * @param {object|null} props.profile                    Hồ sơ đơn vị (địa chỉ)
 * @param {string[]} props.flaggedSections               Nhóm Admin yêu cầu sửa
 * @param {boolean} props.published                      Tin đang tuyển / tạm dừng
 * @param {{ changed: string[], saving: string|null, onSave: (field: string) => void }} props.quick
 */
export default function JobFormFields({ values, setField, errorOf, touch, profile, flaggedSections, published, quick }) {
  const employerAddress = useLocationLabel(profile?.location ?? {});
  const groups = Object.fromEntries(JOB_GROUPS.map((g) => [g.id, g]));
  const flagged = (id) => flaggedSections.includes(id);

  const inputProps = (name) => ({
    id: fieldId(name),
    className: `form-control ${errorOf(name) ? 'is-invalid' : ''}`,
    value: values[name] ?? '',
    onChange: (e) => setField(name, e.target.value),
    onBlur: () => touch(name),
    'aria-invalid': errorOf(name) ? true : undefined,
    'aria-describedby': errorOf(name) ? `${fieldId(name)}-error` : undefined,
  });

  /** Nhãn "Không cần duyệt lại" + nút "Lưu ngay" cho trường đổi nhanh */
  const quickExtra = (name) =>
    published ? (
      <>
        <span className="badge rounded-pill badge-soft badge-soft-success">{f.noReview}</span>
        {quick.changed.includes(name) && (
          <button type="button" className="btn btn-sm btn-outline-success py-0" onClick={() => quick.onSave(name)} disabled={quick.saving === name || Boolean(errorOf(name))}>
            {quick.saving === name && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
            {f.saveNow}
          </button>
        )}
      </>
    ) : null;

  const salaryText = values.salaryNegotiable
    ? vi.job.negotiable
    : values.salaryMin
      ? formatSalary(values.salaryMin, values.salaryMax, values.salaryUnit)
      : null;
  const lowWage = !values.salaryNegotiable && values.salaryUnit === 'hour' && values.salaryMin && values.salaryMin < JOB_CONFIG.lowHourlyWage;

  const textArea = (name, label, { required, maxLength, rows = 3 }) => (
    <div>
      <Label name={name} text={label} required={required} />
      <AutoTextarea
        id={fieldId(name)}
        className={errorOf(name) ? 'is-invalid' : ''}
        value={values[name] ?? ''}
        onValueChange={(value) => setField(name, value)}
        onBlur={() => touch(name)}
        maxLength={maxLength}
        rows={rows}
        counterId={`${fieldId(name)}-count`}
        aria-invalid={errorOf(name) ? true : undefined}
        aria-describedby={[errorOf(name) ? `${fieldId(name)}-error` : null, `${fieldId(name)}-count`, 'job-text-hint'].filter(Boolean).join(' ')}
      />
      <Feedback name={name} message={errorOf(name)} />
    </div>
  );

  return (
    <>
      <Section group={groups.basic} flagged={flagged('basic')}>
        <div>
          <Label name="title" text={f.title} required />
          <input {...inputProps('title')} maxLength={200} placeholder={f.titleHint} />
          <Feedback name="title" message={errorOf('title')} />
          <div className="form-text">{f.titleHint}</div>
        </div>
        <div className="row g-3">
          <div className="col-md-6">
            <IndustrySelect
              id={fieldId('industryId')}
              label={f.industry}
              required
              value={values.industryId}
              onChange={(id) => {
                setField('industryId', id);
                touch('industryId');
              }}
              error={errorOf('industryId')}
            />
          </div>
          <div className="col-md-6">
            <JobTypeChecklist
              id={fieldId('jobTypeIds')}
              label={f.jobType}
              value={values.jobTypeIds}
              onChange={(ids) => setField('jobTypeIds', ids)}
              error={errorOf('jobTypeIds')}
            />
          </div>
        </div>
        <div style={{ maxWidth: 320 }}>
          <Label name="headcount" text={f.headcount} required extra={quickExtra('headcount')} />
          <input {...inputProps('headcount')} type="number" min={1} max={JOB_CONFIG.headcountMax} inputMode="numeric" />
          <Feedback name="headcount" message={errorOf('headcount')} />
        </div>
      </Section>

      <Section group={groups.description} flagged={flagged('description')}>
        <p id="job-text-hint" className="small text-body-secondary mb-0">
          <i className="bi bi-list-ul me-1" aria-hidden="true" />
          {f.textHint}
        </p>
        {textArea('description', f.description, { required: true, maxLength: 5000, rows: 5 })}
        {textArea('requirements', f.requirements, { maxLength: 3000 })}
        {textArea('benefits', f.benefits, { maxLength: 3000 })}
      </Section>

      <Section group={groups.skills} flagged={flagged('skills')}>
        <SkillPicker value={values.skills} onChange={(skills) => setField('skills', skills)} max={JOB_CONFIG.maxSkills} withRequiredToggle label={f.skills} hideLabel error={errorOf('skills')} />
      </Section>

      <Section group={groups.salary} flagged={flagged('salary')}>
        <div className="form-check form-switch">
          <input
            className="form-check-input"
            type="checkbox"
            role="switch"
            id={fieldId('salaryNegotiable')}
            checked={values.salaryNegotiable}
            onChange={(e) => setField('salaryNegotiable', e.target.checked)}
          />
          <label className="form-check-label" htmlFor={fieldId('salaryNegotiable')}>
            {f.negotiable}
          </label>
        </div>
        {!values.salaryNegotiable && (
          <div className="row g-3">
            <div className="col-md-4">
              <Label name="salaryMin" text={f.salaryMin} required />
              <MoneyInput
                id={fieldId('salaryMin')}
                className={errorOf('salaryMin') ? 'is-invalid' : ''}
                value={values.salaryMin}
                onValueChange={(value) => setField('salaryMin', value)}
                onBlur={() => touch('salaryMin')}
                aria-invalid={errorOf('salaryMin') ? true : undefined}
                aria-describedby={errorOf('salaryMin') ? `${fieldId('salaryMin')}-error` : undefined}
              />
              <Feedback name="salaryMin" message={errorOf('salaryMin')} />
            </div>
            <div className="col-md-4">
              <Label name="salaryMax" text={f.salaryMax} />
              <MoneyInput
                id={fieldId('salaryMax')}
                className={errorOf('salaryMax') ? 'is-invalid' : ''}
                value={values.salaryMax}
                onValueChange={(value) => setField('salaryMax', value)}
                onBlur={() => touch('salaryMax')}
                aria-invalid={errorOf('salaryMax') ? true : undefined}
                aria-describedby={errorOf('salaryMax') ? `${fieldId('salaryMax')}-error` : undefined}
              />
              <Feedback name="salaryMax" message={errorOf('salaryMax')} />
            </div>
            <div className="col-md-4">
              <Label name="salaryUnit" text={f.salaryUnit} required />
              <select
                id={fieldId('salaryUnit')}
                className={`form-select ${errorOf('salaryUnit') ? 'is-invalid' : ''}`}
                value={values.salaryUnit ?? ''}
                onChange={(e) => setField('salaryUnit', e.target.value)}
                onBlur={() => touch('salaryUnit')}
              >
                <option value="">{f.salaryUnitPlaceholder}</option>
                {SALARY_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {vi.job.salaryUnits[unit]}
                  </option>
                ))}
              </select>
              <Feedback name="salaryUnit" message={errorOf('salaryUnit')} />
            </div>
          </div>
        )}
        <div>
          <Label name="salaryNote" text={f.salaryNote} />
          <input {...inputProps('salaryNote')} maxLength={200} placeholder={f.salaryNotePlaceholder} />
          <Feedback name="salaryNote" message={errorOf('salaryNote')} />
        </div>
        {salaryText && (
          <div className="alert alert-light border py-2 mb-0" role="status">
            <i className="bi bi-eye me-2" aria-hidden="true" />
            {f.salaryPreview(salaryText)}
          </div>
        )}
        {lowWage && (
          <div className="alert alert-warning py-2 small mb-0" role="status">
            <i className="bi bi-exclamation-triangle me-1" aria-hidden="true" />
            {f.lowWage}
          </div>
        )}
      </Section>

      <Section group={groups.location} flagged={flagged('location')}>
        <div className="form-check form-switch">
          <input
            className="form-check-input"
            type="checkbox"
            role="switch"
            id={fieldId('useEmployerAddress')}
            checked={values.useEmployerAddress}
            onChange={(e) => setField('useEmployerAddress', e.target.checked)}
          />
          <label className="form-check-label" htmlFor={fieldId('useEmployerAddress')}>
            {f.useEmployerAddress}
          </label>
        </div>
        {values.useEmployerAddress ? (
          employerHasAddress(profile) ? (
            <p className="mb-0 text-body-secondary">
              <i className="bi bi-geo-alt me-1" aria-hidden="true" />
              {f.employerAddress([profile.addressLine, employerAddress].filter(Boolean).join(', '))}
            </p>
          ) : (
            <div id={fieldId('location')} tabIndex={-1} className={`alert ${errorOf('location') ? 'alert-danger' : 'alert-warning'} py-2 small mb-0`} role="alert">
              {f.employerAddressMissing}
            </div>
          )
        ) : (
          <>
            <div id={fieldId('location')} tabIndex={-1}>
              <LocationPicker
                value={values.location}
                onChange={(value) => setField('location', value)}
                requiredLevel="ward"
                errors={errorOf('location') ? { wardId: errorOf('location') } : {}}
              />
            </div>
            <div>
              <Label name="workAddress" text={f.workAddress} required />
              <input {...inputProps('workAddress')} maxLength={255} />
              <Feedback name="workAddress" message={errorOf('workAddress')} />
            </div>
          </>
        )}
      </Section>

      <Section group={groups.schedule} flagged={flagged('schedule')}>
        <div id={fieldId('schedules')} tabIndex={-1}>
          <div className="form-label fw-medium">
            {f.schedules} <span className="text-danger" aria-hidden="true">*</span>
          </div>
          <WeekGrid mode="edit" value={values.schedules} onChange={(slots) => setField('schedules', slots)} label={f.schedules} />
          <Feedback name="schedules" message={errorOf('schedules')} />
        </div>
        <div>
          <Label name="scheduleNote" text={f.scheduleNote} />
          <input {...inputProps('scheduleNote')} maxLength={300} placeholder={f.scheduleNotePlaceholder} />
          <Feedback name="scheduleNote" message={errorOf('scheduleNote')} />
        </div>
      </Section>

      <Section group={groups.deadline} flagged={flagged('deadline')}>
        <div style={{ maxWidth: 320 }}>
          <Label name="applicationDeadline" text={f.deadline} required extra={quickExtra('applicationDeadline')} />
          <input {...inputProps('applicationDeadline')} type="date" min={isoDatePlus(1)} max={isoDatePlus(JOB_CONFIG.deadlineMaxDays)} />
          <Feedback name="applicationDeadline" message={errorOf('applicationDeadline')} />
        </div>
        <div className="row g-3">
          <div className="col-md-4">
            <Label name="contactName" text={f.contactName} required />
            <input {...inputProps('contactName')} maxLength={100} autoComplete="name" />
            <Feedback name="contactName" message={errorOf('contactName')} />
          </div>
          <div className="col-md-4">
            <Label name="contactPhone" text={f.contactPhone} required />
            <input {...inputProps('contactPhone')} type="tel" inputMode="numeric" maxLength={10} autoComplete="tel" />
            <Feedback name="contactPhone" message={errorOf('contactPhone')} />
          </div>
          <div className="col-md-4">
            <Label name="contactEmail" text={f.contactEmail} />
            <input {...inputProps('contactEmail')} type="email" inputMode="email" autoComplete="email" />
            <Feedback name="contactEmail" message={errorOf('contactEmail')} />
          </div>
        </div>
      </Section>
    </>
  );
}
