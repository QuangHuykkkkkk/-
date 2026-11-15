import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as employerApi from '../../../api/employerApi';
import * as jobApi from '../../../api/jobApi';
import PageHeader from '../../../components/common/PageHeader';
import StatusBadge from '../../../components/common/StatusBadge';
import WeekGrid from '../../../components/common/WeekGrid';
import JobDetailView from '../../../components/jobs/JobDetailView';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatVnd } from '../../../utils/format';
import { weeklyHours } from '../../../utils/jobFormat';
import ApiErrorAlert from '../../auth/ApiErrorAlert';

const t = vi.jobs;
const LIVE = ['open', 'paused', 'pending_review'];
const FIELD_ORDER = ['title', 'industryId', 'vacancies', 'locationId', 'address', 'salaryMin', 'salaryMax', 'schedules', 'description', 'requirements', 'benefits', 'skills', 'deadline'];
const DAY_SHORT = vi.weekGrid.daysShort;

const EMPTY = {
  title: '',
  industryId: '',
  vacancies: '1',
  workArrangement: 'onsite',
  locationId: '',
  address: '',
  salaryType: 'hourly',
  salaryMin: '',
  salaryMax: '',
  isScheduleFlexible: false,
  schedules: [],
  description: '',
  requirements: '',
  benefits: '',
  skills: [],
  deadline: '',
};

const fromJob = (job) => ({
  title: job.title ?? '',
  industryId: job.industryId ? String(job.industryId) : '',
  vacancies: String(job.vacancies ?? 1),
  workArrangement: job.workArrangement ?? 'onsite',
  locationId: job.locationId ? String(job.locationId) : '',
  address: job.address ?? '',
  salaryType: job.salaryType ?? 'hourly',
  salaryMin: job.salaryMin != null ? String(job.salaryMin) : '',
  salaryMax: job.salaryMax != null ? String(job.salaryMax) : '',
  isScheduleFlexible: Boolean(job.isScheduleFlexible),
  schedules: job.schedules ?? [],
  description: job.description ?? '',
  requirements: job.requirements ?? '',
  benefits: job.benefits ?? '',
  skills: (job.skills ?? []).map((s) => ({ skillId: s.skillId, isRequired: s.isRequired })),
  deadline: job.deadlineDate ?? '',
});

/** Giá trị form → payload API */
const toPayload = (v) => ({
  title: v.title,
  industryId: v.industryId ? Number(v.industryId) : null,
  vacancies: v.vacancies === '' ? null : Number(v.vacancies),
  workArrangement: v.workArrangement,
  locationId: v.locationId ? Number(v.locationId) : null,
  address: v.address,
  salaryType: v.salaryType,
  salaryMin: v.salaryType === 'negotiable' || v.salaryMin === '' ? null : Number(v.salaryMin),
  salaryMax: v.salaryType === 'negotiable' || v.salaryMax === '' ? null : Number(v.salaryMax),
  isScheduleFlexible: v.isScheduleFlexible,
  schedules: v.isScheduleFlexible ? [] : v.schedules,
  description: v.description,
  requirements: v.requirements,
  benefits: v.benefits,
  skills: v.skills,
  deadline: v.deadline,
});

const summary = (schedules) => {
  const groups = new Map();
  for (const s of schedules) {
    const key = `${s.start}–${s.end}`;
    groups.set(key, [...(groups.get(key) ?? []), s.dayOfWeek]);
  }
  return [...groups.entries()].map(([time, days]) => `${days.sort().map((d) => DAY_SHORT[d - 1]).join(', ')} ${time}`).join(' · ');
};

const addDays = (days) => {
  const d = new Date(Date.now() + days * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Ô nhập có nhãn + lỗi (dùng cho input / select / textarea) */
function Field({ label, error, hint, children, id, counter }) {
  return (
    <div className="mb-3">
      <label htmlFor={id} className="form-label fw-medium">
        {label}
      </label>
      {children}
      {error && (
        <div className="invalid-feedback d-block" role="alert">
          {error}
        </div>
      )}
      <div className="d-flex justify-content-between gap-2">
        {hint && !error ? <div className="form-text mt-1">{hint}</div> : <span />}
        {counter && <div className="form-text mt-1 text-nowrap">{counter}</div>}
      </div>
    </div>
  );
}

/** Tạo / sửa tin tuyển dụng. */
export default function EmployerJobFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const base = useId();
  useDocumentTitle(editing ? t.form.editTitle : t.form.createTitle);

  const [load, setLoad] = useState({ loading: true, error: null });
  const [meta, setMeta] = useState(null);
  const [job, setJob] = useState(null);
  const [verified, setVerified] = useState(false);
  const [values, setValues] = useState(EMPTY);
  const [dirty, setDirty] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [check, setCheck] = useState({ loading: false, errors: {}, flags: [], willAutoPublish: false });
  const [saving, setSaving] = useState(null); // 'draft' | 'submit' | null
  const [apiError, setApiError] = useState(null);
  const [preview, setPreview] = useState(false);
  const refs = useRef({});

  const loadAll = useCallback(async () => {
    setLoad({ loading: true, error: null });
    try {
      const [metaData, profileData, jobData] = await Promise.all([
        jobApi.getMeta(),
        employerApi.getProfile(),
        editing ? jobApi.getMyJob(id) : Promise.resolve(null),
      ]);
      setMeta(metaData);
      setVerified(profileData.profile?.verificationStatus === 'verified');
      if (jobData) {
        setJob(jobData);
        setValues(fromJob(jobData));
      } else if (profileData.profile?.address) {
        setValues((prev) => ({ ...prev, address: profileData.profile.address }));
      }
      setLoad({ loading: false, error: null });
    } catch (error) {
      setLoad({ loading: false, error });
    }
  }, [editing, id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Cảnh báo khi rời trang còn thay đổi chưa lưu
  useEffect(() => {
    if (!dirty) return undefined;
    const handler = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  // Kiểm tra trực tiếp với server (0,8 giây sau lần gõ cuối)
  const payload = useMemo(() => toPayload(values), [values]);
  useEffect(() => {
    if (load.loading || !meta) return undefined;
    setCheck((prev) => ({ ...prev, loading: true }));
    const timer = setTimeout(async () => {
      try {
        const data = await jobApi.checkJob(payload);
        setCheck({ loading: false, ...data });
      } catch {
        setCheck((prev) => ({ ...prev, loading: false }));
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [payload, load.loading, meta]);

  const setField = (field, value) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setServerErrors((prev) => ({ ...prev, [field]: '' }));
    setDirty(true);
  };
  const bind = (field) => ({
    id: `${base}-${field}`,
    value: values[field],
    onChange: (e) => setField(field, e.target.value),
    ref: (el) => {
      refs.current[field] = el;
    },
  });

  const status = job?.status ?? 'draft';
  const live = LIVE.includes(status);
  const errors = { ...(showErrors ? check.errors : {}), ...Object.fromEntries(Object.entries(serverErrors).filter(([, v]) => v)) };
  const fieldError = (field) => errors[field] ?? '';
  const invalid = (field) => (fieldError(field) ? 'is-invalid' : '');
  const errorCount = Object.keys(check.errors ?? {}).length;

  const save = async (submit) => {
    setSaving(submit ? 'submit' : 'draft');
    setApiError(null);
    setServerErrors({});
    if (submit) setShowErrors(true);
    try {
      const body = { ...payload, submit };
      const result = editing ? await jobApi.updateJob(id, body) : await jobApi.createJob(body);
      setDirty(false);
      toast.success(result.message);
      navigate(`/ntd/tin-tuyen-dung/${result.job.id}`, { replace: !editing });
    } catch (error) {
      if (error.data?.errors) {
        setServerErrors(error.data.errors);
        setShowErrors(true);
        const first = FIELD_ORDER.find((f) => error.data.errors[f]);
        refs.current[first]?.focus?.();
        refs.current[first]?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      } else {
        setApiError(error);
      }
    } finally {
      setSaving(null);
    }
  };

  // ----- Kỹ năng: chưa chọn → Bắt buộc → Ưu tiên → bỏ chọn -----
  const toggleSkill = (skillId) => {
    const current = values.skills.find((s) => s.skillId === skillId);
    let next;
    if (!current) {
      if (values.skills.length >= meta.limits.skillsMax) return;
      next = [...values.skills, { skillId, isRequired: true }];
    } else if (current.isRequired) {
      next = values.skills.map((s) => (s.skillId === skillId ? { ...s, isRequired: false } : s));
    } else {
      next = values.skills.filter((s) => s.skillId !== skillId);
    }
    setField('skills', next);
  };

  if (load.loading) {
    return (
      <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
        <span className="spinner-border spinner-border-sm" aria-hidden="true" />
        {vi.common.loading}
      </div>
    );
  }
  if (load.error) return <ApiErrorAlert error={load.error} onRetry={load.error.status === 404 ? undefined : loadAll} />;
  if (job && ['closed', 'hidden'].includes(status)) {
    return (
      <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2">
        <span className="flex-grow-1">{t.form.notEditable}</span>
        <Link to={`/ntd/tin-tuyen-dung/${job.id}`} className="btn btn-sm btn-outline-secondary">
          {t.my.actions.view}
        </Link>
      </div>
    );
  }

  const L = meta.limits;
  const salaryKey = values.salaryType.toUpperCase();
  const hours = weeklyHours(values.schedules);
  const previewJob = {
    ...payload,
    title: values.title || '—',
    industry: meta.industries.find((i) => String(i.id) === values.industryId) ?? null,
    province: meta.provinces.find((p) => String(p.id) === values.locationId)?.name ?? null,
    scheduleSummary: summary(values.schedules),
    deadlineDate: values.deadline,
    skills: values.skills.map((s) => ({ ...s, name: meta.skills.find((k) => k.id === s.skillId)?.name ?? '' })),
  };

  const breadcrumbs = [
    { label: t.my.title, to: '/ntd/tin-tuyen-dung' },
    { label: editing ? t.form.editTitle : t.form.createTitle },
  ];

  return (
    <>
      <PageHeader
        title={editing ? t.form.editTitle : t.form.createTitle}
        breadcrumbs={breadcrumbs}
        actions={
          <div className="d-flex align-items-center gap-2">
            {job && <StatusBadge domain="job" status={status} audience="employer" size="md" />}
            <button type="button" className="btn btn-outline-secondary" onClick={() => setPreview((p) => !p)} aria-pressed={preview}>
              <i className={`bi ${preview ? 'bi-pencil' : 'bi-eye'} me-1`} aria-hidden="true" />
              {preview ? t.my.actions.edit : t.form.preview}
            </button>
          </div>
        }
      />

      {!verified && (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2">
          <i className="bi bi-shield-exclamation" aria-hidden="true" />
          <span className="flex-grow-1">{t.form.notVerified}</span>
          <Link to="/ntd/xac-minh" className="btn btn-sm btn-warning">
            {t.form.goVerify}
          </Link>
        </div>
      )}
      {live && <div className="alert alert-info small">{t.form.liveEditNote}</div>}
      {status === 'rejected' && job?.rejectionReason && (
        <div className="alert alert-danger">
          <div className="fw-semibold">{t.form.rejectedNote}</div>
          {t.detail.rejectionReason}: {job.rejectionReason}
        </div>
      )}
      <ApiErrorAlert error={apiError} />

      {preview ? (
        <>
          <h2 className="h3 fw-bold mb-3">{previewJob.title}</h2>
          <JobDetailView job={previewJob} />
        </>
      ) : (
        <div className="row g-4">
          <div className="col-xl-8">
            {/* ----- Thông tin cơ bản ----- */}
            <section className="card mb-4">
              <div className="card-body">
                <h2 className="h5 fw-semibold mb-3">{t.sections.basic}</h2>
                <Field label={t.fields.title} id={`${base}-title`} error={fieldError('title')} hint={t.hints.title} counter={`${values.title.length}/${L.titleMax}`}>
                  <input className={`form-control ${invalid('title')}`} maxLength={L.titleMax} {...bind('title')} />
                </Field>
                <div className="row">
                  <div className="col-md-6">
                    <Field label={t.fields.industry} id={`${base}-industryId`} error={fieldError('industryId')}>
                      <select className={`form-select ${invalid('industryId')}`} {...bind('industryId')}>
                        <option value="">{vi.employerProfile.selectPlaceholder}</option>
                        {meta.industries.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="col-md-3 col-6">
                    <Field label={t.fields.vacancies} id={`${base}-vacancies`} error={fieldError('vacancies')}>
                      <input type="number" min={1} max={L.vacanciesMax} className={`form-control ${invalid('vacancies')}`} {...bind('vacancies')} />
                    </Field>
                  </div>
                  <div className="col-md-3 col-6">
                    <Field label={t.fields.workArrangement} id={`${base}-workArrangement`}>
                      <select className="form-select" {...bind('workArrangement')}>
                        {meta.workArrangements.map((w) => (
                          <option key={w} value={w}>
                            {t.workArrangements[w]}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </div>
              </div>
            </section>

            {/* ----- Địa điểm ----- */}
            <section className="card mb-4">
              <div className="card-body">
                <h2 className="h5 fw-semibold mb-3">{t.sections.location}</h2>
                <div className="row">
                  <div className="col-md-5">
                    <Field label={t.fields.province} id={`${base}-locationId`} error={fieldError('locationId')}>
                      <select className={`form-select ${invalid('locationId')}`} {...bind('locationId')}>
                        <option value="">{vi.employerProfile.selectPlaceholder}</option>
                        {meta.provinces.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="col-md-7">
                    <Field
                      label={`${t.fields.address}${values.workArrangement === 'remote' ? ` ${vi.employerProfile.optional}` : ''}`}
                      id={`${base}-address`}
                      error={fieldError('address')}
                      hint={t.hints.address}
                    >
                      <input className={`form-control ${invalid('address')}`} maxLength={255} {...bind('address')} />
                    </Field>
                  </div>
                </div>
              </div>
            </section>

            {/* ----- Lương ----- */}
            <section className="card mb-4">
              <div className="card-body">
                <h2 className="h5 fw-semibold mb-3">{t.sections.salary}</h2>
                <div className="d-flex flex-wrap gap-2 mb-3" role="radiogroup" aria-label={t.fields.salaryType}>
                  {meta.salaryTypes.map((type) => (
                    <button
                      key={type}
                      type="button"
                      role="radio"
                      aria-checked={values.salaryType === type}
                      className={`btn btn-sm ${values.salaryType === type ? 'btn-primary' : 'btn-outline-secondary'}`}
                      onClick={() => setField('salaryType', type)}
                    >
                      {t.salaryTypes[type]}
                    </button>
                  ))}
                </div>
                {values.salaryType !== 'negotiable' && (
                  <div className="row">
                    <div className="col-md-6">
                      <Field
                        label={`${t.fields.salaryMin} (${t.salaryUnitShort[values.salaryType]})`}
                        id={`${base}-salaryMin`}
                        error={fieldError('salaryMin')}
                        hint={t.hints.minWage(formatVnd(L.minWage[salaryKey]))}
                      >
                        <input type="number" min={0} step={1000} className={`form-control ${invalid('salaryMin')}`} {...bind('salaryMin')} />
                      </Field>
                    </div>
                    <div className="col-md-6">
                      <Field label={`${t.fields.salaryMax} (${t.salaryUnitShort[values.salaryType]})`} id={`${base}-salaryMax`} error={fieldError('salaryMax')}>
                        <input type="number" min={0} step={1000} className={`form-control ${invalid('salaryMax')}`} {...bind('salaryMax')} />
                      </Field>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* ----- Lịch làm việc ----- */}
            <section className="card mb-4">
              <div className="card-body">
                <h2 className="h5 fw-semibold mb-1">{t.sections.schedule}</h2>
                <p className="small text-body-secondary">{t.hints.schedule}</p>
                <div className="form-check mb-3">
                  <input
                    id={`${base}-flexible`}
                    type="checkbox"
                    className="form-check-input"
                    checked={values.isScheduleFlexible}
                    onChange={(e) => setField('isScheduleFlexible', e.target.checked)}
                  />
                  <label className="form-check-label" htmlFor={`${base}-flexible`}>
                    {t.fields.flexible}
                  </label>
                </div>
                {!values.isScheduleFlexible && (
                  <div ref={(el) => (refs.current.schedules = el)} tabIndex={-1}>
                    <WeekGrid mode="edit" value={values.schedules} onChange={(slots) => setField('schedules', slots)} />
                    {hours > 0 && (
                      <div className={`small mt-2 ${hours > L.maxWeeklyHours ? 'text-warning-emphasis fw-semibold' : 'text-body-secondary'}`}>
                        {t.hints.weeklyHours(Math.round(hours * 10) / 10)}
                      </div>
                    )}
                  </div>
                )}
                {fieldError('schedules') && (
                  <div className="invalid-feedback d-block" role="alert">
                    {fieldError('schedules')}
                  </div>
                )}
              </div>
            </section>

            {/* ----- Nội dung ----- */}
            <section className="card mb-4">
              <div className="card-body">
                <h2 className="h5 fw-semibold mb-3">{t.sections.content}</h2>
                <Field
                  label={t.fields.description}
                  id={`${base}-description`}
                  error={fieldError('description')}
                  hint={t.hints.description}
                  counter={`${values.description.length}/${L.descriptionMax}`}
                >
                  <textarea rows={6} maxLength={L.descriptionMax} className={`form-control ${invalid('description')}`} {...bind('description')} />
                </Field>
                <Field
                  label={`${t.fields.requirements} ${vi.employerProfile.optional}`}
                  id={`${base}-requirements`}
                  error={fieldError('requirements')}
                  hint={t.hints.requirements}
                  counter={`${values.requirements.length}/${L.textMax}`}
                >
                  <textarea rows={4} maxLength={L.textMax} className={`form-control ${invalid('requirements')}`} {...bind('requirements')} />
                </Field>
                <Field
                  label={`${t.fields.benefits} ${vi.employerProfile.optional}`}
                  id={`${base}-benefits`}
                  error={fieldError('benefits')}
                  hint={t.hints.benefits}
                  counter={`${values.benefits.length}/${L.textMax}`}
                >
                  <textarea rows={4} maxLength={L.textMax} className={`form-control ${invalid('benefits')}`} {...bind('benefits')} />
                </Field>
              </div>
            </section>

            {/* ----- Kỹ năng & hạn nộp ----- */}
            <section className="card mb-4">
              <div className="card-body">
                <h2 className="h5 fw-semibold mb-1">{t.sections.skills}</h2>
                <p className="small text-body-secondary">{t.hints.skills(L.skillsMax)}</p>
                <div className="d-flex flex-wrap gap-2 mb-3" ref={(el) => (refs.current.skills = el)}>
                  {meta.skills.map((skill) => {
                    const chosen = values.skills.find((s) => s.skillId === skill.id);
                    let className = 'btn-outline-secondary';
                    if (chosen?.isRequired) className = 'btn-primary';
                    else if (chosen) className = 'btn-outline-primary';
                    return (
                      <button
                        key={skill.id}
                        type="button"
                        className={`btn btn-sm rounded-pill ${className}`}
                        aria-pressed={Boolean(chosen)}
                        onClick={() => toggleSkill(skill.id)}
                      >
                        {chosen && <i className={`bi ${chosen.isRequired ? 'bi-check2' : 'bi-star'} me-1`} aria-hidden="true" />}
                        {skill.name}
                        {chosen && <span className="ms-1 small">({chosen.isRequired ? t.skillRequired : t.skillPreferred})</span>}
                      </button>
                    );
                  })}
                </div>
                {fieldError('skills') && <div className="invalid-feedback d-block mb-2">{fieldError('skills')}</div>}

                <div style={{ maxWidth: 260 }}>
                  <Field label={t.fields.deadline} id={`${base}-deadline`} error={fieldError('deadline')} hint={t.hints.deadline(L.deadlineMaxDays)}>
                    <input type="date" min={addDays(1)} max={addDays(L.deadlineMaxDays)} className={`form-control ${invalid('deadline')}`} {...bind('deadline')} />
                  </Field>
                </div>
              </div>
            </section>
          </div>

          {/* ----- Cột phải: kiểm tra + quy định + nút ----- */}
          <div className="col-xl-4">
            <div className="position-sticky" style={{ top: '1rem' }}>
              <section className="card mb-3">
                <div className="card-body">
                  <h2 className="h6 fw-semibold mb-2">
                    {t.form.checkTitle}
                    {check.loading && <span className="spinner-border spinner-border-sm ms-2 text-body-tertiary" aria-label={t.form.checking} />}
                  </h2>
                  {errorCount > 0 && (
                    <p className="small text-body-secondary mb-2">
                      <i className="bi bi-pencil-square me-1" aria-hidden="true" />
                      {t.form.checkErrors(errorCount)}
                    </p>
                  )}
                  {check.flags?.length > 0 ? (
                    <>
                      <p className="small text-warning-emphasis fw-medium mb-1">{t.form.checkFlags}</p>
                      <ul className="small mb-0 ps-3">
                        {check.flags.map((flag) => (
                          <li key={flag.key} className={flag.severity === 'high' ? 'text-danger' : 'text-warning-emphasis'}>
                            {flag.message}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    errorCount === 0 && (
                      <p className="small text-success mb-0">
                        <i className="bi bi-check-circle-fill me-1" aria-hidden="true" />
                        {t.form.checkOk}
                      </p>
                    )
                  )}
                </div>
              </section>

              <section className="card mb-3">
                <div className="card-body d-grid gap-2">
                  {live ? (
                    <button type="button" className="btn btn-primary" onClick={() => save(true)} disabled={Boolean(saving) || !verified}>
                      {saving === 'submit' && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                      {t.form.saveChanges}
                    </button>
                  ) : (
                    <>
                      <button type="button" className="btn btn-primary" onClick={() => save(true)} disabled={Boolean(saving) || !verified}>
                        {saving === 'submit' && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                        <i className="bi bi-send me-1" aria-hidden="true" />
                        {t.form.submit}
                      </button>
                      <button type="button" className="btn btn-outline-secondary" onClick={() => save(false)} disabled={Boolean(saving)}>
                        {saving === 'draft' && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                        {t.form.saveDraft}
                      </button>
                    </>
                  )}
                </div>
              </section>

              <section className="card bg-body-tertiary border-0">
                <div className="card-body small">
                  <div className="fw-semibold mb-1">
                    <i className="bi bi-shield-check me-1" aria-hidden="true" />
                    {t.form.safety}
                  </div>
                  <ul className="mb-0 ps-3">
                    {t.form.rules.map((rule) => (
                      <li key={rule}>{rule}</li>
                    ))}
                  </ul>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
