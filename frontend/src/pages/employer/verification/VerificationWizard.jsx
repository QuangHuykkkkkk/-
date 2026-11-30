import { useId, useMemo, useRef, useState } from 'react';
import { saveVerificationDraft, submitVerification } from '../../../api/employerApi';
import LocationPicker from '../../../components/catalog/LocationPicker';
import useLocationLabel from '../../../components/catalog/useLocationLabel';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import FileDropzone from '../../../components/common/FileDropzone';
import RadioCardGroup from '../../../components/common/RadioCardGroup';
import { EMPLOYER_TYPE_OPTIONS } from '../../../constants/employer';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { getFieldErrors } from '../../../utils/apiErrors';
import { formatTime } from '../../../utils/format';
import { validateTaxCode, validateText } from '../../../utils/validators';
import EkycStep from './ekyc/EkycStep';
import { EKYC_DOCUMENT_KEYS, similarity, validateEkycStep } from './ekyc/ekycValidation';

const t = vi.verification;
const EKYC_STEP = 3;
const DOCUMENTS_STEP = 4;
const REVIEW_STEP = 5;
const STEP_OF_FIELD = {
  employerType: 0,
  legalName: 1,
  taxCode: 1,
  registeredLocation: 1,
  addressLine: 1,
  representativeName: 2,
  representativeTitle: 2,
  idNumber: EKYC_STEP,
  ekyc: EKYC_STEP,
};

/** Bước chứa lỗi server trả về (ekyc.*, documents.<key>, trường thường) */
const stepOfError = (key) => {
  if (key.startsWith('ekyc')) return EKYC_STEP;
  if (key.startsWith('documents.')) return EKYC_DOCUMENT_KEYS.includes(key.slice(10)) ? EKYC_STEP : DOCUMENTS_STEP;
  return STEP_OF_FIELD[key] ?? 0;
};

const emptyData = {
  employerType: '',
  legalName: '',
  taxCode: '',
  registeredLocation: { provinceId: null, wardId: null },
  addressLine: '',
  representativeName: '',
  representativeTitle: '',
  idNumber: '',
  idNumberLast4: '',
  documents: {},
  ekyc: null,
};

/** Giấy tờ không thuộc phiên eKYC (phiên eKYC luôn phải làm lại ở mỗi lần gửi) */
const withoutEkycDocuments = (documents = {}) =>
  Object.fromEntries(Object.entries(documents).filter(([key]) => !EKYC_DOCUMENT_KEYS.includes(key)));

/** Dữ liệu ban đầu: nháp đang có → dữ liệu lần gửi trước → trống */
const initialData = (verification, mode) => {
  if (verification.draft?.data && mode !== 'update') {
    const draft = verification.draft.data;
    return { ...emptyData, ...draft, ekyc: null, documents: withoutEkycDocuments(draft.documents) };
  }
  const previous = verification.current;
  if (!previous) return emptyData;
  return {
    ...emptyData,
    ...previous.data,
    idNumber: '',
    ekyc: null,
    documents: withoutEkycDocuments(previous.documents),
  };
};

const otherDocuments = (requirements, type) => (requirements[type] ?? []).filter((doc) => !EKYC_DOCUMENT_KEYS.includes(doc.key));

const validateStep = (step, data, requirements) => {
  const errors = {};
  if (step === 0 && !data.employerType) errors.employerType = vi.validation.employerTypeRequired;
  if (step === 1) {
    errors.legalName = validateText(data.legalName, { required: true, max: 200, requiredMessage: vi.validation.fieldRequired });
    errors.taxCode = validateTaxCode(data.taxCode, data.employerType);
    if (!data.registeredLocation?.wardId) errors.registeredLocation = vi.validation.locationWardRequired;
    errors.addressLine = validateText(data.addressLine, { required: true, max: 255 });
  }
  if (step === 2) {
    errors.representativeName = validateText(data.representativeName, { required: true, max: 100 });
    errors.representativeTitle =
      data.employerType === 'individual' ? '' : validateText(data.representativeTitle, { required: true, max: 100 });
  }
  if (step === EKYC_STEP) Object.assign(errors, validateEkycStep(data.ekyc, data.documents, data));
  if (step === DOCUMENTS_STEP) {
    for (const doc of otherDocuments(requirements, data.employerType)) {
      if (!data.documents?.[doc.key]) errors[`documents.${doc.key}`] = vi.validation.documentRequired;
    }
  }
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v));
};

/** Thanh bước: progress + nhãn */
function WizardSteps({ step }) {
  const total = t.steps.length;
  const percent = Math.round((Math.min(step, total) / total) * 100);
  return (
    <div className="mb-4">
      <div className="d-flex justify-content-between small text-body-secondary mb-1">
        <span>{step >= REVIEW_STEP ? t.reviewStep : t.stepOf(step + 1, total)}</span>
        <span>{percent}%</span>
      </div>
      <div className="progress" role="progressbar" aria-label={t.title} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} style={{ height: 8 }}>
        <div className="progress-bar" style={{ width: `${percent}%` }} />
      </div>
      <ol className="wizard-steps">
        {t.steps.map((label, index) => {
          const state = index < step ? 'is-done' : index === step ? 'is-current' : '';
          return (
            <li key={label} className={`wizard-step ${state}`} aria-current={index === step ? 'step' : undefined}>
              <span className="wizard-step-num" aria-hidden="true">
                {index < step ? <i className="bi bi-check-lg" /> : index + 1}
              </span>
              <span className="wizard-step-label">{label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const FixBadge = () => <span className="badge rounded-pill badge-soft badge-soft-warning">{t.needsFix}</span>;

/**
 * Wizard 5 bước gửi xác minh: Loại hình → Thông tin pháp lý → Người đại diện → Xác thực CCCD (eKYC) → Giấy tờ → Kiểm tra & gửi.
 *
 * @param {object} props
 * @param {object} props.verification  Dữ liệu GET /employer/verification
 * @param {'new'|'fix'|'update'} props.mode  fix = cần bổ sung / bị từ chối; update = đã xác minh, gửi lần mới
 * @param {(result: object) => void} props.onSubmitted
 */
export default function VerificationWizard({ verification, mode, onSubmitted }) {
  const toast = useToast();
  const formId = useId();
  const { requirements, config } = verification;
  const flagged = useMemo(
    () => new Set(mode === 'fix' ? verification.current?.flaggedFields ?? [] : []),
    [mode, verification],
  );

  const [data, setData] = useState(() => initialData(verification, mode));
  // Phiên eKYC không nằm trong nháp → tiếp tục nháp thì quay lại tối đa bước Xác thực CCCD
  const [step, setStep] = useState(() => (mode !== 'update' ? Math.min(verification.draft?.step ?? 0, EKYC_STEP) : 0));
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [draftState, setDraftState] = useState({ status: verification.draft?.savedAt ? 'saved' : 'idle', savedAt: verification.draft?.savedAt });
  const [committed, setCommitted] = useState(false);
  const [commitError, setCommitError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const headingRef = useRef(null);

  const addressLabel = useLocationLabel(data.registeredLocation);
  const stepErrors = step < REVIEW_STEP ? validateStep(step, data, requirements) : {};
  const errorOf = (key) => serverErrors[key] || (showErrors ? stepErrors[key] : '') || '';
  const docs = otherDocuments(requirements, data.employerType);

  const set = (key, value) => {
    setData((prev) => ({ ...prev, [key]: value }));
    setServerErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  /** Cập nhật từ bước eKYC: xoá lỗi server của bước này khi dữ liệu đổi */
  const updateFromEkyc = (fn) => {
    setData(fn);
    setServerErrors((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([key]) => stepOfError(key) !== EKYC_STEP && key !== 'representativeName')),
    );
  };

  const goTo = async (nextStep) => {
    setDraftState((prev) => ({ ...prev, status: 'saving' }));
    setStep(nextStep);
    setShowErrors(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => headingRef.current?.focus(), 0);
    try {
      const draft = await saveVerificationDraft(nextStep, data);
      setDraftState({ status: 'saved', savedAt: draft.savedAt ?? new Date().toISOString() });
    } catch {
      setDraftState((prev) => ({ ...prev, status: 'failed' }));
    }
  };

  const next = () => {
    if (Object.keys(stepErrors).length) {
      setShowErrors(true);
      return;
    }
    goTo(step + 1);
  };

  const handleSubmit = async () => {
    try {
      const result = await submitVerification(data);
      setConfirmOpen(false);
      toast.success(t.submitted);
      onSubmitted(result);
    } catch (err) {
      setConfirmOpen(false);
      const fields = getFieldErrors(err);
      const missing = err.data?.missingDocuments ?? [];
      const mapped = { ...fields };
      missing.forEach((key) => {
        mapped[`documents.${key}`] = vi.validation.documentRequired;
      });
      if (Object.keys(mapped).length) {
        setServerErrors(mapped);
        const firstStep = Math.min(...Object.keys(mapped).map(stepOfError));
        setStep(firstStep);
        toast.error(t.submitInvalid);
      } else {
        toast.error(err.message);
      }
    }
  };

  const textField = (key, label, { required, hint, maxLength = 200, ...rest } = {}) => {
    const message = errorOf(key);
    const isFlagged = flagged.has(key);
    return (
      <div className={isFlagged ? 'needs-fix' : ''}>
        <label htmlFor={`${formId}-${key}`} className="form-label fw-medium d-flex align-items-center gap-2">
          <span>
            {label}
            {required && <span className="text-danger" aria-hidden="true"> *</span>}
          </span>
          {isFlagged && <FixBadge />}
        </label>
        <input
          id={`${formId}-${key}`}
          className={`form-control ${message ? 'is-invalid' : ''}`}
          value={data[key] ?? ''}
          onChange={(e) => set(key, e.target.value)}
          maxLength={maxLength}
          aria-invalid={message ? true : undefined}
          aria-describedby={[message ? `${formId}-${key}-error` : null, hint ? `${formId}-${key}-hint` : null].filter(Boolean).join(' ') || undefined}
          {...rest}
        />
        {message && (
          <div id={`${formId}-${key}-error`} className="invalid-feedback" role="alert">
            {message}
          </div>
        )}
        {hint && (
          <div id={`${formId}-${key}-hint`} className="form-text">
            {hint}
          </div>
        )}
      </div>
    );
  };

  const typeLabel = vi.employerTypes[data.employerType]?.label ?? '—';
  const ekycFront = data.ekyc?.front ?? {};
  const ekycFace = data.ekyc?.face;

  const summary = [
    { step: 0, rows: [[t.fields.employerType, typeLabel]] },
    {
      step: 1,
      rows: [
        [t.fields.legalName, data.legalName],
        [t.fields.taxCode, data.taxCode || '—'],
        [t.fields.registeredAddress, [data.addressLine, addressLabel].filter(Boolean).join(', ')],
      ],
    },
    {
      step: 2,
      rows: [
        [t.fields.representativeName, data.representativeName],
        [t.fields.representativeTitle, data.representativeTitle || '—'],
      ],
    },
    {
      step: EKYC_STEP,
      rows: [
        [t.fields.idNumber, data.idNumber ? `••••••••${data.idNumber.slice(-4)}` : '—'],
        [vi.ekyc.fields.fullName, ekycFront.fullName],
        [t.ekycSummary.dateOfBirth, ekycFront.dateOfBirth],
        [t.ekycSummary.expiryDate, ekycFront.expiryDate],
        [t.ekycSummary.face, ekycFace?.matched ? t.ekycSummary.faceOk(similarity(ekycFace.distance)) : '—'],
      ],
    },
    ...(docs.length
      ? [{ step: DOCUMENTS_STEP, rows: docs.map((doc) => [doc.label, data.documents?.[doc.key]?.originalName ?? '—']) }]
      : []),
  ];

  return (
    <div className="card">
      <div className="card-body p-3 p-md-4">
        <WizardSteps step={step} />

        <h2 ref={headingRef} tabIndex={-1} className="h5 fw-bold mb-3">
          {step >= REVIEW_STEP ? t.summaryTitle : t.steps[step]}
        </h2>

        {step === 0 && (
          <div className={flagged.has('employerType') ? 'needs-fix' : ''}>
            <RadioCardGroup
              legend={t.typeQuestion}
              options={EMPLOYER_TYPE_OPTIONS}
              value={data.employerType}
              onChange={(value) => set('employerType', value)}
              error={errorOf('employerType')}
              badge={flagged.has('employerType') && <FixBadge />}
            />
          </div>
        )}

        {step === 1 && (
          <div className="d-grid gap-3">
            {textField('legalName', t.legalName, {
              required: true,
              hint: data.employerType === 'individual' ? t.legalNameIndividualHint : t.legalNameHint,
            })}
            {textField('taxCode', data.employerType === 'individual' ? t.taxCodeOptional : t.taxCode, {
              required: data.employerType !== 'individual',
              inputMode: 'numeric',
              maxLength: 13,
              onChange: (e) => set('taxCode', e.target.value.replace(/\D/g, '')),
            })}
            <div className={flagged.has('registeredAddress') ? 'needs-fix' : ''}>
              <div className="form-label fw-medium d-flex align-items-center gap-2">
                {t.registeredAddress}
                {flagged.has('registeredAddress') && <FixBadge />}
              </div>
              <LocationPicker
                value={data.registeredLocation}
                onChange={(value) => set('registeredLocation', value)}
                requiredLevel="ward"
                errors={errorOf('registeredLocation') ? { wardId: errorOf('registeredLocation') } : {}}
              />
            </div>
            {textField('addressLine', t.addressLine, { required: true, maxLength: 255 })}
          </div>
        )}

        {step === 2 && (
          <div className="d-grid gap-3">
            {textField('representativeName', t.representativeName, { required: true, maxLength: 100, autoComplete: 'name' })}
            {textField('representativeTitle', data.employerType === 'individual' ? t.representativeTitleOptional : t.representativeTitle, {
              required: data.employerType !== 'individual',
              maxLength: 100,
            })}
            <div className="alert alert-info py-2 small d-flex gap-2 mb-0" role="note">
              <i className="bi bi-person-vcard" aria-hidden="true" />
              {t.representativeIdNote}
            </div>
          </div>
        )}

        {step === EKYC_STEP && (
          <EkycStep data={data} update={updateFromEkyc} errorOf={errorOf} flagged={flagged} fixBadge={<FixBadge />} />
        )}

        {step === DOCUMENTS_STEP && docs.length === 0 && <p className="text-body-secondary mb-0">{t.noExtraDocuments}</p>}

        {step === DOCUMENTS_STEP && docs.length > 0 && (
          <div className="d-grid gap-3">
            <p className="text-body-secondary mb-0">{t.documentsIntro}</p>
            <div className="alert alert-secondary py-2 small d-flex gap-2 mb-0" role="note">
              <i className="bi bi-lock-fill" aria-hidden="true" />
              {vi.files.privateNote}
            </div>
            {docs.map((doc) => {
              const key = `documents.${doc.key}`;
              const isFlagged = flagged.has(key);
              return (
                <div key={doc.key} className={isFlagged ? 'needs-fix' : ''}>
                  <FileDropzone
                    label={doc.label}
                    required
                    value={data.documents?.[doc.key] ?? null}
                    onChange={(file) => {
                      setData((prev) => ({ ...prev, documents: { ...prev.documents, [doc.key]: file } }));
                      setServerErrors((prev) => ({ ...prev, [key]: undefined }));
                    }}
                    purpose="verification_document"
                    accept={['.pdf', '.jpg', '.jpeg', '.png']}
                    hint={vi.files.documentHint}
                    error={errorOf(key)}
                    flagged={isFlagged}
                    badge={isFlagged && <FixBadge />}
                  />
                </div>
              );
            })}
          </div>
        )}

        {step >= REVIEW_STEP && (
          <div>
            {summary.map((section) => (
              <section key={section.step} className="border rounded-3 p-3 mb-3">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <h3 className="h6 fw-bold mb-0">{t.steps[section.step]}</h3>
                  <button type="button" className="btn btn-sm btn-link" onClick={() => goTo(section.step)}>
                    {t.summaryEdit}
                    <span className="visually-hidden"> {t.steps[section.step]}</span>
                  </button>
                </div>
                <dl className="row mb-0 small">
                  {section.rows.map(([label, value]) => (
                    <div className="col-12 d-flex flex-wrap gap-2 py-1" key={label}>
                      <dt className="fw-normal text-body-secondary" style={{ minWidth: 180 }}>
                        {label}
                      </dt>
                      <dd className="mb-0 fw-medium">{value || '—'}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
            <div className="form-check">
              <input
                className={`form-check-input ${commitError ? 'is-invalid' : ''}`}
                type="checkbox"
                id={`${formId}-commit`}
                checked={committed}
                onChange={(e) => {
                  setCommitted(e.target.checked);
                  setCommitError('');
                }}
                aria-describedby={commitError ? `${formId}-commit-error` : undefined}
              />
              <label className="form-check-label" htmlFor={`${formId}-commit`}>
                {t.commit}
              </label>
              {commitError && (
                <div id={`${formId}-commit-error`} className="invalid-feedback" role="alert">
                  {commitError}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="card-footer bg-body d-flex flex-wrap align-items-center gap-2 py-3">
        <span className="small text-body-secondary me-auto" aria-live="polite">
          {draftState.status === 'saving' && t.draftSaving}
          {draftState.status === 'saved' && draftState.savedAt && t.draftSaved(formatTime(draftState.savedAt))}
          {draftState.status === 'failed' && <span className="text-warning-emphasis">{t.draftFailed}</span>}
        </span>
        {step > 0 && (
          <button type="button" className="btn btn-outline-secondary" onClick={() => goTo(step - 1)}>
            <i className="bi bi-arrow-left me-1" aria-hidden="true" />
            {t.back}
          </button>
        )}
        {step < REVIEW_STEP ? (
          <button type="button" className="btn btn-primary" onClick={next}>
            {t.next}
            <i className="bi bi-arrow-right ms-1" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (!committed) {
                setCommitError(vi.validation.commitRequired);
                return;
              }
              setConfirmOpen(true);
            }}
          >
            <i className="bi bi-send me-1" aria-hidden="true" />
            {t.submit}
          </button>
        )}
      </div>

      <ConfirmDialog
        show={confirmOpen}
        title={t.confirmTitle}
        description={t.confirmText(config.slaText)}
        confirmLabel={t.submit}
        onConfirm={handleSubmit}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
