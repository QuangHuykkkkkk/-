import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as employerApi from '../../api/employerApi';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { formatDate } from '../../utils/format';
import { normalizeTaxCode, validateTaxCode } from '../../utils/taxCode';
import { isEmail } from '../../utils/validators';
import ApiErrorAlert from '../auth/ApiErrorAlert';
import SubmitButton from '../auth/SubmitButton';
import TextField from '../auth/TextField';

const t = vi.employerProfile;
const TYPES = ['company', 'store'];
const IDENTITY_FIELDS = ['employerType', 'companyName', 'taxCode'];
const FIELD_ORDER = ['employerType', 'companyName', 'taxCode', 'contactName', 'contactPhone', 'contactEmail', 'website', 'address', 'description'];

const EMPTY = {
  employerType: '',
  companyName: '',
  taxCode: '',
  contactName: '',
  contactPhone: '',
  contactEmail: '',
  website: '',
  address: '',
  companySize: '',
  description: '',
};

const fromProfile = (profile) =>
  Object.fromEntries(Object.keys(EMPTY).map((key) => [key, profile?.[key] ?? '']));

const validate = (v) => {
  const v8n = t.validation;
  const name = v.companyName.trim();
  const phone = v.contactPhone.replace(/[\s.]/g, '');
  return {
    employerType: v.employerType ? '' : v8n.typeRequired,
    companyName: !name ? v8n.nameRequired : name.length < 2 || name.length > 200 ? v8n.nameLength : '',
    taxCode: v.employerType ? validateTaxCode(v.employerType, v.taxCode) : '',
    contactName: v.contactName.trim().length >= 2 ? '' : v8n.contactNameRequired,
    contactPhone: !phone ? v8n.phoneRequired : /^(0|\+84)(3|5|7|8|9)\d{8}$/.test(phone) ? '' : v8n.phoneInvalid,
    contactEmail: v.contactEmail.trim() && !isEmail(v.contactEmail) ? v8n.emailInvalid : '',
    website: v.website.trim() && !/^https?:\/\/[^\s.]+\.[^\s]{2,}$/i.test(v.website.trim()) ? v8n.websiteInvalid : '',
    address: v.address.trim().length >= 5 ? '' : v8n.addressRequired,
    description: v.description.length > 2000 ? v8n.descriptionLength : '',
  };
};

/** Hồ sơ đơn vị của nhà tuyển dụng — tạo mới hoặc cập nhật. */
export default function EmployerProfilePage() {
  useDocumentTitle(t.title);
  const toast = useToast();
  const sizeId = useId();
  const descId = useId();

  const [loadState, setLoadState] = useState({ loading: true, error: null });
  const [profile, setProfile] = useState(null);
  const [values, setValues] = useState(EMPTY);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [serverErrors, setServerErrors] = useState({});
  const [confirmReverify, setConfirmReverify] = useState(false);
  const refs = useRef({});

  const load = useCallback(async () => {
    setLoadState({ loading: true, error: null });
    try {
      const data = await employerApi.getProfile();
      setProfile(data.profile);
      setValues(fromProfile(data.profile));
      setLoadState({ loading: false, error: null });
    } catch (error) {
      setLoadState({ loading: false, error });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const status = profile?.verificationStatus ?? 'not_submitted';
  const identityLocked = status === 'pending';
  const errors = { ...validate(values) };
  for (const [field, message] of Object.entries(serverErrors)) if (!errors[field]) errors[field] = message;
  const visibleError = (field) => (touched[field] || submitted ? errors[field] : '');

  const setField = (field) => (event) => {
    setValues((prev) => ({ ...prev, [field]: event.target.value }));
    setServerErrors((prev) => ({ ...prev, [field]: '' }));
  };
  const touch = (field) => () => setTouched((prev) => ({ ...prev, [field]: true }));

  const identityChanged =
    profile &&
    IDENTITY_FIELDS.some((field) =>
      field === 'taxCode'
        ? normalizeTaxCode(values.taxCode) !== (profile.taxCode ?? '')
        : values[field].trim() !== (profile[field] ?? ''),
    );

  const save = async () => {
    setSaving(true);
    setApiError(null);
    try {
      const payload = { ...values, taxCode: normalizeTaxCode(values.taxCode) };
      const data = await employerApi.updateProfile(payload);
      setProfile(data.profile);
      setValues(fromProfile(data.profile));
      setSubmitted(false);
      setTouched({});
      toast.success(data.verificationReset ? vi.employerProfile.reverifyTitle : t.saved);
    } catch (error) {
      if (error.data?.errors) setServerErrors(error.data.errors);
      else if (error.status === 409) setApiError({ message: error.message });
      else setApiError(error);
    } finally {
      setSaving(false);
      setConfirmReverify(false);
    }
  };

  const handleSubmit = (event) => {
    event?.preventDefault();
    setSubmitted(true);
    const firstInvalid = FIELD_ORDER.find((field) => errors[field]);
    if (firstInvalid) {
      refs.current[firstInvalid]?.focus();
      return;
    }
    if (status === 'verified' && identityChanged) {
      setConfirmReverify(true);
      return;
    }
    save();
  };

  if (loadState.loading) {
    return (
      <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
        <span className="spinner-border spinner-border-sm" aria-hidden="true" />
        {vi.common.loading}
      </div>
    );
  }
  if (loadState.error) return <ApiErrorAlert error={loadState.error} onRetry={load} />;

  const type = values.employerType;
  const bind = (field) => ({
    ref: (el) => {
      refs.current[field] = el;
    },
    value: values[field],
    onChange: setField(field),
    onBlur: touch(field),
    error: visibleError(field),
  });

  return (
    <>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        actions={<StatusBadge domain="verification" status={status} audience="employer" size="md" />}
      />

      {status === 'not_submitted' || status === 'rejected' ? (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2" role="status">
          <i className="bi bi-shield-exclamation" aria-hidden="true" />
          <span className="flex-grow-1">{t.notVerifiedBanner}</span>
          {profile && (
            <Link to="/ntd/xac-minh" className="btn btn-sm btn-warning">
              {t.verifyNow}
            </Link>
          )}
        </div>
      ) : null}
      {status === 'pending' && (
        <div className="alert alert-info d-flex flex-wrap align-items-center gap-2" role="status">
          <i className="bi bi-hourglass-split" aria-hidden="true" />
          <span className="flex-grow-1">{t.lockedPending}</span>
          <Link to="/ntd/xac-minh" className="btn btn-sm btn-outline-primary">
            {t.goToVerification}
          </Link>
        </div>
      )}
      {status === 'verified' && (
        <div className="alert alert-success d-flex gap-2" role="status">
          <i className="bi bi-patch-check-fill" aria-hidden="true" />
          {t.verifiedBanner(formatDate(profile.verifiedAt))}
        </div>
      )}

      <ApiErrorAlert error={apiError} onRetry={apiError?.status !== undefined ? handleSubmit : undefined} retrying={saving} />

      <form onSubmit={handleSubmit} noValidate style={{ maxWidth: 820 }}>
        <section className="card mb-4">
          <div className="card-body">
            <h2 className="h5 fw-semibold mb-3">{t.sectionType}</h2>
            <div className="row g-2" role="radiogroup" aria-label={t.sectionType}>
              {TYPES.map((option) => (
                <div className="col-md-6" key={option}>
                  <label
                    className={`card h-100 p-3 ${type === option ? 'border-primary bg-primary-subtle' : ''} ${
                      identityLocked ? 'opacity-75' : ''
                    }`}
                    style={{ cursor: identityLocked ? 'not-allowed' : 'pointer' }}
                  >
                    <span className="d-flex gap-2">
                      <input
                        ref={option === TYPES[0] ? (el) => (refs.current.employerType = el) : undefined}
                        type="radio"
                        name="employerType"
                        className="form-check-input mt-1"
                        value={option}
                        checked={type === option}
                        onChange={setField('employerType')}
                        disabled={identityLocked}
                      />
                      <span>
                        <span className="fw-semibold d-block">{t.types[option].label}</span>
                        <span className="small text-body-secondary">{t.types[option].hint}</span>
                      </span>
                    </span>
                  </label>
                </div>
              ))}
            </div>
            <p className="small text-body-secondary mt-2 mb-0">
              <i className="bi bi-info-circle me-1" aria-hidden="true" />
              {t.typeNote}
            </p>
            {visibleError('employerType') && (
              <div className="text-danger small mt-2" role="alert">
                {visibleError('employerType')}
              </div>
            )}
          </div>
        </section>

        <section className="card mb-4">
          <div className="card-body">
            <h2 className="h5 fw-semibold mb-3">{t.sectionIdentity}</h2>
            <TextField
              label={t.companyName[type || 'company']}
              autoComplete="organization"
              maxLength={200}
              disabled={identityLocked}
              required
              {...bind('companyName')}
            />
            <TextField
              label={t.taxCode}
              inputMode="numeric"
              maxLength={16}
              hint={t.taxCodeHint[type || 'company']}
              disabled={identityLocked}
              required
              {...bind('taxCode')}
            />
            <TextField label={t.address} autoComplete="street-address" maxLength={255} required className="mb-0" {...bind('address')} />
          </div>
        </section>

        <section className="card mb-4">
          <div className="card-body">
            <h2 className="h5 fw-semibold mb-3">{t.sectionContact}</h2>
            <div className="row">
              <div className="col-md-6">
                <TextField label={t.contactName} autoComplete="name" maxLength={100} required {...bind('contactName')} />
              </div>
              <div className="col-md-6">
                <TextField label={t.contactPhone} type="tel" autoComplete="tel" inputMode="tel" maxLength={15} required {...bind('contactPhone')} />
              </div>
              <div className="col-md-6">
                <TextField
                  label={`${t.contactEmail} ${t.optional}`}
                  type="email"
                  autoComplete="email"
                  maxLength={191}
                  hint={t.contactEmailHint}
                  {...bind('contactEmail')}
                />
              </div>
              <div className="col-md-6">
                <TextField label={`${t.website} ${t.optional}`} type="url" placeholder="https://" maxLength={255} {...bind('website')} />
              </div>
            </div>
          </div>
        </section>

        <section className="card mb-4">
          <div className="card-body">
            <h2 className="h5 fw-semibold mb-3">{t.sectionAbout}</h2>
            <div className="mb-3" style={{ maxWidth: 320 }}>
              <label htmlFor={sizeId} className="form-label fw-medium">
                {t.companySize} {t.optional}
              </label>
              <select id={sizeId} className="form-select" value={values.companySize} onChange={setField('companySize')}>
                <option value="">{t.selectPlaceholder}</option>
                {t.companySizes.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>
            <label htmlFor={descId} className="form-label fw-medium">
              {t.description} {t.optional}
            </label>
            <textarea
              id={descId}
              ref={(el) => (refs.current.description = el)}
              className={`form-control ${visibleError('description') ? 'is-invalid' : ''}`}
              rows={5}
              maxLength={2000}
              value={values.description}
              onChange={setField('description')}
              onBlur={touch('description')}
            />
            <div className="d-flex justify-content-between">
              <div className="invalid-feedback d-block">{visibleError('description')}</div>
              <div className="form-text">{values.description.length}/2000</div>
            </div>
          </div>
        </section>

        <SubmitButton loading={saving} className="btn btn-primary px-4">
          {t.save}
        </SubmitButton>
      </form>

      <ConfirmDialog
        show={confirmReverify}
        title={t.reverifyTitle}
        description={t.reverifyText}
        confirmLabel={t.reverifyConfirm}
        tone="danger"
        onConfirm={save}
        onCancel={() => setConfirmReverify(false)}
      />
    </>
  );
}
