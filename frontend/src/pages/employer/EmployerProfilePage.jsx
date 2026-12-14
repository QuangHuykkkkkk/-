import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getEmployerProfile, updateEmployerProfile } from '../../api/employerApi';
import IndustryMultiSelect from '../../components/catalog/IndustryMultiSelect';
import LocationPicker from '../../components/catalog/LocationPicker';
import useLocationLabel from '../../components/catalog/useLocationLabel';
import FileDropzone from '../../components/common/FileDropzone';
import PageHeader from '../../components/common/PageHeader';
import RadioCardGroup from '../../components/common/RadioCardGroup';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import { EMPLOYER_TYPE_OPTIONS } from '../../constants/employer';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useToast from '../../hooks/useToast';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import vi from '../../i18n/vi';
import { getFieldErrors, isVersionConflict } from '../../utils/apiErrors';
import { formatDate } from '../../utils/format';
import { validateOptionalEmail, validateText, validateVnPhone, validateWebsite } from '../../utils/validators';
import './EmployerProfilePage.css';

const t = vi.employerProfile;
const DESCRIPTION_MAX = 2000;

const EDITABLE = [
  'logo', 'displayName', 'employerType', 'industries', 'description', 'website', 'location',
  'addressLine', 'contactEmail', 'contactPhone', 'representativeName', 'representativeTitle',
];

const pickForm = (profile) => Object.fromEntries(EDITABLE.map((key) => [key, profile[key] ?? (key === 'location' ? {} : '')]));

const validate = (form) => ({
  displayName: validateText(form.displayName, { required: true, max: 200, requiredMessage: vi.validation.displayNameRequired }),
  description: validateText(form.description, { max: DESCRIPTION_MAX }),
  website: validateWebsite(form.website),
  addressLine: validateText(form.addressLine, { max: 255 }),
  contactEmail: validateOptionalEmail(form.contactEmail),
  contactPhone: validateVnPhone(form.contactPhone),
  representativeName: validateText(form.representativeName, { max: 100 }),
  representativeTitle: validateText(form.representativeTitle, { max: 100 }),
});

/** Khung xem trước trang công khai — cập nhật ngay khi gõ */
function PublicPreview({ form, verifiedAt }) {
  const industries = form.industries.map((x) => x.name).join(', ');
  const address = useLocationLabel(form.location);
  const fullAddress = [form.addressLine, address].filter(Boolean).join(', ');

  return (
    <aside className="card position-sticky profile-preview" aria-label={t.preview}>
      <div className="card-header bg-body">
        <h2 className="h6 fw-bold mb-0">{t.preview}</h2>
        <div className="small text-body-secondary">{t.previewHint}</div>
      </div>
      <div className="card-body" aria-live="polite">
        <div className="d-flex align-items-center gap-3 mb-3">
          {form.logo?.url ? (
            <img src={form.logo.url} alt="" className="profile-preview-logo" />
          ) : (
            <span className="profile-preview-logo" aria-hidden="true">
              <i className="bi bi-shop" />
            </span>
          )}
          <div className="min-w-0">
            <div className="fw-bold fs-5 text-truncate">{form.displayName?.trim() || t.previewName}</div>
            <VerifiedBadge verifiedAt={verifiedAt} />
          </div>
        </div>
        <ul className="list-unstyled small d-grid gap-1 mb-3">
          {form.employerType && (
            <li>
              <i className="bi bi-briefcase me-2 text-body-secondary" aria-hidden="true" />
              {vi.employerTypes[form.employerType]?.label}
              {industries && ` · ${industries}`}
            </li>
          )}
          {fullAddress && (
            <li>
              <i className="bi bi-geo-alt me-2 text-body-secondary" aria-hidden="true" />
              {fullAddress}
            </li>
          )}
          {form.website && (
            <li className="text-truncate">
              <i className="bi bi-globe me-2 text-body-secondary" aria-hidden="true" />
              {form.website}
            </li>
          )}
          {form.contactPhone && (
            <li>
              <i className="bi bi-telephone me-2 text-body-secondary" aria-hidden="true" />
              {form.contactPhone}
            </li>
          )}
        </ul>
        <p className={`small profile-preview-description ${form.description ? '' : 'text-body-secondary fst-italic'}`}>
          {form.description || t.previewNoDescription}
        </p>
        <div className="border-top pt-2 small">
          <div className="fw-semibold mb-1">{t.previewJobs}</div>
          <div className="text-body-secondary">{t.previewNoJobs}</div>
        </div>
      </div>
    </aside>
  );
}

/** /ntd/ho-so — Hồ sơ đơn vị */
export default function EmployerProfilePage() {
  useDocumentTitle(t.title);
  const toast = useToast();
  const formId = useId();
  const { data: profile, loading, error, reload, setData } = useFetch(getEmployerProfile, []);

  const [form, setForm] = useState(null);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const fieldRefs = useRef({});

  // Nạp form khi có dữ liệu mới từ server
  useEffect(() => {
    if (profile) {
      setForm(pickForm(profile));
      setTouched({});
      setSubmitted(false);
      setServerErrors({});
    }
  }, [profile]);

  const initial = useMemo(() => (profile ? JSON.stringify(pickForm(profile)) : ''), [profile]);
  const dirty = Boolean(form) && JSON.stringify(form) !== initial;
  const unsavedDialog = useUnsavedChanges(dirty && !saving);

  if (error && !profile) {
    return (
      <>
        <PageHeader title={t.title} />
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <span className="flex-grow-1">{t.loadError}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
            {vi.common.retry}
          </button>
        </div>
      </>
    );
  }

  if (loading && !form) {
    return (
      <>
        <PageHeader title={t.title} subtitle={t.subtitle} />
        <div className="row g-4 placeholder-glow" aria-busy="true">
          <div className="col-lg-8">
            {[1, 2, 3].map((n) => (
              <div className="card mb-3" key={n}>
                <div className="card-body">
                  <span className="placeholder col-4 mb-3 d-block" />
                  <span className="placeholder col-12 placeholder-lg mb-2 d-block" />
                  <span className="placeholder col-8 placeholder-lg d-block" />
                </div>
              </div>
            ))}
          </div>
          <div className="col-lg-4">
            <div className="card">
              <div className="card-body">
                <span className="placeholder col-6 d-block mb-3" />
                <span className="placeholder col-10 d-block" />
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (!form) return null;

  const errors = validate(form);
  const visible = (key) => serverErrors[key] || ((touched[key] || submitted) && errors[key]) || '';
  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setServerErrors((prev) => ({ ...prev, [key]: undefined }));
  };
  const bind = (key) => ({
    id: `${formId}-${key}`,
    value: form[key] ?? '',
    onChange: (e) => setField(key, e.target.value),
    onBlur: () => setTouched((prev) => ({ ...prev, [key]: true })),
    className: `form-control ${visible(key) ? 'is-invalid' : ''}`,
    'aria-invalid': visible(key) ? true : undefined,
    'aria-describedby': visible(key) ? `${formId}-${key}-error` : undefined,
    ref: (el) => {
      fieldRefs.current[key] = el;
    },
  });
  const feedback = (key) =>
    visible(key) ? (
      <div id={`${formId}-${key}-error`} className="invalid-feedback" role="alert">
        {visible(key)}
      </div>
    ) : null;
  const label = (key, text, required) => (
    <label htmlFor={`${formId}-${key}`} className="form-label fw-medium">
      {text}
      {required && <span className="text-danger" aria-hidden="true"> *</span>}
    </label>
  );

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    const firstInvalid = Object.keys(errors).find((key) => errors[key]);
    if (firstInvalid) {
      fieldRefs.current[firstInvalid]?.focus();
      toast.error(t.fixErrors);
      return;
    }
    setSaving(true);
    setConflict(false);
    try {
      const payload = {
        ...form,
        displayName: form.displayName.trim(),
        industryIds: form.industries.map((x) => x.id),
        version: profile.version,
      };
      const saved = await updateEmployerProfile(payload);
      setData(saved);
      toast.success(t.saved);
    } catch (err) {
      if (isVersionConflict(err)) setConflict(true);
      else {
        const fields = getFieldErrors(err);
        if (Object.keys(fields).length) {
          setServerErrors(fields);
          fieldRefs.current[Object.keys(fields)[0]]?.focus();
        } else {
          toast.error(err.message);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const verified = profile.verifiedInfo;

  return (
    <>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        breadcrumbs={[{ label: vi.dashboard.employerArea, to: '/ntd' }, { label: t.title }]}
      />

      {verified && (
        <div className="alert alert-success d-flex gap-2" role="note">
          <i className="bi bi-shield-check fs-5" aria-hidden="true" />
          <div>{t.verifiedAlert}</div>
        </div>
      )}

      {conflict && (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2" role="alert">
          <i className="bi bi-exclamation-triangle-fill" aria-hidden="true" />
          <span className="flex-grow-1">{vi.catalog.conflict}</span>
          <button
            type="button"
            className="btn btn-sm btn-warning"
            onClick={() => {
              setConflict(false);
              reload();
            }}
          >
            {vi.catalog.reload}
          </button>
        </div>
      )}

      <div className="row g-4 align-items-start">
        <div className="col-lg-8">
          <form id={formId} onSubmit={handleSubmit} noValidate>
            {verified && (
              <section className="card mb-3">
                <div className="card-header bg-body">
                  <h2 className="h6 fw-bold mb-0">{t.cards.legal}</h2>
                </div>
                <div className="card-body">
                  <dl className="row g-3 mb-0">
                    {[
                      ['legalName', verified.legalName],
                      ['taxCode', verified.taxCode || '—'],
                      ['registeredAddress', verified.registeredAddress],
                    ].map(([key, value]) => (
                      <div className="col-12" key={key}>
                        <dt className="small fw-medium mb-1">{t[key]}</dt>
                        <dd className="verified-field d-flex align-items-center gap-2 mb-0">
                          <i className="bi bi-shield-fill-check text-success-emphasis" aria-hidden="true" />
                          <span className="flex-grow-1">{value}</span>
                          <span className="visually-hidden">({t.verifiedField})</span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <div className="small text-body-secondary mt-3">
                    {formatDate(profile.verifiedAt)} ·{' '}
                    <Link to="/ntd/xac-minh?cap-nhat=1">{t.resubmit}</Link>
                  </div>
                </div>
              </section>
            )}

            <section className="card mb-3">
              <div className="card-header bg-body">
                <h2 className="h6 fw-bold mb-0">{t.cards.display}</h2>
              </div>
              <div className="card-body d-grid gap-3">
                <FileDropzone
                  label={t.logo}
                  value={form.logo}
                  onChange={(file) => setField('logo', file)}
                  purpose="logo"
                  accept={['.jpg', '.jpeg', '.png', '.webp']}
                  hint={vi.files.logoHint}
                  round
                />
                <div>
                  {label('displayName', t.displayName, true)}
                  <input {...bind('displayName')} maxLength={200} autoComplete="organization" />
                  {feedback('displayName')}
                </div>
                <RadioCardGroup
                  legend={t.type}
                  options={EMPLOYER_TYPE_OPTIONS}
                  value={form.employerType}
                  onChange={(value) => setField('employerType', value)}
                />
                <IndustryMultiSelect
                  value={form.industries}
                  onChange={(list) => {
                    setField('industries', list);
                    setServerErrors((prev) => ({ ...prev, industryIds: undefined }));
                  }}
                  label={t.industry}
                  error={serverErrors.industryIds}
                />
                <div>
                  {label('description', t.description)}
                  <textarea {...bind('description')} rows={5} maxLength={DESCRIPTION_MAX} aria-describedby={`${formId}-description-hint`} />
                  {feedback('description')}
                  <div id={`${formId}-description-hint`} className="form-text d-flex justify-content-between gap-3">
                    <span>{t.descriptionHint}</span>
                    <span className="text-nowrap">{t.charCount(form.description.length, DESCRIPTION_MAX)}</span>
                  </div>
                </div>
                <div>
                  {label('website', t.website)}
                  <input {...bind('website')} type="url" inputMode="url" placeholder="https://" autoComplete="url" />
                  {feedback('website')}
                </div>
              </div>
            </section>

            <section className="card mb-3">
              <div className="card-header bg-body">
                <h2 className="h6 fw-bold mb-0">{t.cards.address}</h2>
              </div>
              <div className="card-body d-grid gap-3">
                <LocationPicker value={form.location} onChange={(value) => setField('location', value)} requiredLevel="ward" />
                <div>
                  {label('addressLine', t.addressLine)}
                  <input {...bind('addressLine')} maxLength={255} autoComplete="street-address" />
                  {feedback('addressLine')}
                </div>
              </div>
            </section>

            <section className="card mb-3">
              <div className="card-header bg-body">
                <h2 className="h6 fw-bold mb-0">{t.cards.contact}</h2>
              </div>
              <div className="card-body row g-3">
                <div className="col-md-6">
                  {label('contactEmail', t.contactEmail)}
                  <input {...bind('contactEmail')} type="email" inputMode="email" autoComplete="email" />
                  {feedback('contactEmail')}
                </div>
                <div className="col-md-6">
                  {label('contactPhone', t.contactPhone)}
                  <input {...bind('contactPhone')} type="tel" inputMode="numeric" maxLength={10} autoComplete="tel" placeholder="0901234567" />
                  {feedback('contactPhone')}
                </div>
                <div className="col-md-6">
                  {label('representativeName', t.representativeName)}
                  <input {...bind('representativeName')} maxLength={100} autoComplete="name" />
                  {feedback('representativeName')}
                </div>
                <div className="col-md-6">
                  {label('representativeTitle', t.representativeTitle)}
                  <input {...bind('representativeTitle')} maxLength={100} autoComplete="organization-title" />
                  {feedback('representativeTitle')}
                </div>
              </div>
              <div className="card-footer profile-savebar d-flex flex-wrap align-items-center gap-2 py-3">
                <span className={`small me-auto ${dirty ? 'text-warning-emphasis fw-medium' : 'text-body-secondary'}`} aria-live="polite">
                  <i className={`bi ${dirty ? 'bi-circle-fill' : 'bi-check2-circle'} me-1`} aria-hidden="true" />
                  {dirty ? t.dirty : t.clean}
                </span>
                <button type="submit" className="btn btn-primary" disabled={saving || !dirty}>
                  {saving && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                  {t.save}
                </button>
              </div>
            </section>
          </form>
        </div>

        <div className="col-lg-4">
          <PublicPreview form={form} verifiedAt={profile.verifiedAt} />
        </div>
      </div>

      {unsavedDialog}
    </>
  );
}
