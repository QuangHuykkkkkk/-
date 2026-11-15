import { useEffect, useId, useRef, useState } from 'react';
import * as employerApi from '../../../api/employerApi';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatDate } from '../../../utils/format';
import { computeIdExpiry, validateIdNumber } from '../../../utils/taxCode';
import ApiErrorAlert from '../../auth/ApiErrorAlert';
import FaceScan from './FaceScan';
import ImageUploadField from './ImageUploadField';
import { FaceResultPanel, IdentityResultPanels, LicenseResultPanel, ReadRow } from './ResultPanels';

const t = vi.verification;
const v8n = t.validation;
const STEPS = ['license', 'identity', 'review'];

const EMPTY_ID = {
  idNumber: '',
  representativeName: '',
  dob: '',
  gender: '',
  residence: '',
  hometown: '',
  expiresAt: '',
  issuedBy: '',
  issuedAt: '',
};

/** Trường nào lấy từ kết quả đọc ảnh nào (chỉ điền vào ô còn trống) */
const FILL_FROM = {
  idFront: {
    idNumber: 'idNumber',
    representativeName: 'fullName',
    dob: 'dob',
    gender: 'gender',
    residence: 'residence',
    hometown: 'hometown',
    expiresAt: 'expiresAt',
    issuedAt: 'issuedAt',
  },
  idBack: { issuedAt: 'issuedAt', issuedBy: 'issuedBy', expiresAt: 'expiresAt', residence: 'residence', hometown: 'hometown' },
};

const todayIso = () => new Date().toISOString().slice(0, 10);

/** So khớp họ tên không phân biệt dấu / hoa thường (giống backend personNameSimilarity) */
const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
const sameName = (a, b) => {
  const left = new Set(fold(a));
  const right = new Set(fold(b));
  if (!left.size || !right.size) return null;
  const common = [...left].filter((w) => right.has(w)).length;
  return (2 * common) / (left.size + right.size) >= 0.85;
};

const validateId = (v) => {
  const today = todayIso();
  const errors = {
    representativeName: v.representativeName.trim().length >= 2 ? '' : v8n.nameRequired,
    idNumber: validateIdNumber(v.idNumber),
    dob: !v.dob ? v8n.dobRequired : v.dob > today ? v8n.futureDate : '',
    gender: v.gender ? '' : v8n.genderRequired,
    residence: v.residence.trim().length >= 5 ? '' : v8n.residenceRequired,
    hometown: v.hometown.trim().length >= 3 ? '' : v8n.hometownRequired,
    issuedAt: !v.issuedAt ? v8n.issuedAtRequired : v.issuedAt > today ? v8n.futureDate : '',
    expiresAt: '',
  };
  if (!errors.issuedAt && v.dob && v.issuedAt < v.dob) errors.issuedAt = v8n.issuedAfterDob;
  const expiry = v.expiresAt || computeIdExpiry(v.dob, v.issuedAt);
  if (expiry && expiry < today) errors.expiresAt = v8n.expired;
  return errors;
};

/** Lỗi chặn từ server → bước cần sửa */
const stepOfIssue = (key) =>
  /^(documents|quality_businessLicense|quality_workplacePhoto|tax_|license_)/.test(key) ? 'license' : 'identity';

const imageReady = (value) => value?.file && value.state !== 'failed' && value.state !== 'checking';

function Stepper({ current, maxReached, onSelect }) {
  return (
    <ol className="list-unstyled d-flex flex-wrap gap-2 mb-4" aria-label={t.title}>
      {STEPS.map((step, index) => {
        const active = index === current;
        const reachable = index <= maxReached;
        return (
          <li key={step}>
            <button
              type="button"
              className={`btn btn-sm rounded-pill ${active ? 'btn-primary' : reachable ? 'btn-outline-primary' : 'btn-outline-secondary'}`}
              aria-current={active ? 'step' : undefined}
              disabled={!reachable}
              onClick={() => onSelect(index)}
            >
              <span className="fw-semibold me-1">{index + 1}.</span>
              {t.steps[step]}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Form xác minh 3 bước — bắt buộc CẢ giấy phép kinh doanh VÀ danh tính người đại diện (CCCD + khuôn mặt).
 * @param {{ employerType: 'company'|'store', onSubmitted: () => void }} props
 */
export default function VerificationWizard({ employerType, onSubmitted }) {
  const toast = useToast();
  const consentId = useId();
  const noteId = useId();
  const topRef = useRef(null);

  const [step, setStep] = useState(0);
  const [maxReached, setMaxReached] = useState(0);
  const [images, setImages] = useState({});
  const [idInfo, setIdInfo] = useState(EMPTY_ID);
  const [autoFilled, setAutoFilled] = useState(false);
  const [consent, setConsent] = useState(false);
  const [scan, setScan] = useState(null);
  const [face, setFace] = useState({ status: 'none', similarity: null, message: '', expiresAt: null });
  const [faceNotice, setFaceNotice] = useState('');
  const [note, setNote] = useState('');
  const [showErrors, setShowErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [issues, setIssues] = useState([]);
  const [apiError, setApiError] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  // Cập nhật đồng hồ để phát hiện kết quả xác thực khuôn mặt hết hạn
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);

  const resetFace = () => {
    setScan(null);
    setFace({ status: 'none', similarity: null, message: '', expiresAt: null });
  };

  const setImage = (kind) => (value) => {
    setImages((prev) => ({ ...prev, [kind]: value }));
    if (kind === 'idFront' && scan) {
      resetFace();
      setFaceNotice(t.identity.faceReset);
    }
    const fill = FILL_FROM[kind];
    const extracted = value?.extracted;
    if (fill && extracted) {
      let filled = false;
      setIdInfo((prev) => {
        const next = { ...prev };
        for (const [field, source] of Object.entries(fill)) {
          if (!next[field] && extracted[source]) {
            next[field] = String(extracted[source]);
            filled = true;
          }
        }
        return next;
      });
      if (filled || Object.values(fill).some((source) => extracted[source])) setAutoFilled(true);
    }
  };

  const setIdField = (field, value) => setIdInfo((prev) => ({ ...prev, [field]: value }));

  // Quét xong → xác thực khuôn mặt ngay với CCCD mặt trước
  const handleScan = async (result) => {
    setScan(result);
    setFaceNotice('');
    if (!result) {
      setFace({ status: 'none', similarity: null, message: '', expiresAt: null });
      return;
    }
    setFace({ status: 'checking', similarity: null, message: '', expiresAt: null });
    try {
      const data = await employerApi.faceCheck({ token: result.token, idFront: images.idFront.file, blobs: result.blobs });
      setFace({ status: data.status, similarity: data.similarity, message: '', expiresAt: data.expiresAt });
      setScan({ ...result, expiresAt: data.expiresAt });
    } catch (error) {
      setScan(null);
      setFace({
        status: 'failed',
        similarity: null,
        message: error.data?.issues?.[0]?.message ?? error.message,
        expiresAt: null,
      });
    }
  };

  // Ảnh quét ở động tác "nhìn thẳng" để đặt cạnh ảnh CCCD
  const [selfieUrl, setSelfieUrl] = useState(null);
  useEffect(() => {
    if (!scan?.blobs) {
      setSelfieUrl(null);
      return undefined;
    }
    const index = Math.max(0, scan.steps.indexOf('front'));
    const url = URL.createObjectURL(scan.blobs[index]);
    setSelfieUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [scan?.blobs, scan?.steps]);

  // ----- Kiểm tra từng bước -----
  const idErrors = validateId(idInfo);
  const licenseValue = images.businessLicense;
  const licenseRep = licenseValue?.extracted?.representative ?? null;
  const licenseMatch = licenseRep && idInfo.representativeName ? sameName(licenseRep, idInfo.representativeName) : null;
  const faceExpired = face.expiresAt && new Date(face.expiresAt).getTime() < now;
  const faceOk = ['match', 'review'].includes(face.status) && !faceExpired;
  const frontReady = imageReady(images.idFront);
  let faceStatus = face.status;
  if (faceExpired) faceStatus = 'expired';
  else if (faceStatus === 'none' && (!consent || !frontReady)) faceStatus = 'waiting';

  const imageError = (kind, required) => {
    const value = images[kind];
    if (!value?.file) return required ? t.upload.required : '';
    if (value.state === 'failed') return t.upload.notPassed;
    return '';
  };

  const stepValid = (name) => {
    if (name === 'license') {
      return imageReady(images.businessLicense) && !imageError('workplacePhoto', false) && images.workplacePhoto?.state !== 'checking';
    }
    if (name === 'identity') {
      return (
        imageReady(images.idFront) &&
        imageReady(images.idBack) &&
        Object.values(idErrors).every((e) => !e) &&
        consent &&
        faceOk
      );
    }
    return true;
  };

  const goTo = (index) => {
    setStep(index);
    setMaxReached((prev) => Math.max(prev, index));
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const next = () => {
    const name = STEPS[step];
    if (!stepValid(name)) {
      setShowErrors((prev) => ({ ...prev, [name]: true }));
      return;
    }
    goTo(step + 1);
  };

  const submit = async () => {
    setShowErrors({ license: true, identity: true });
    const invalid = STEPS.findIndex((name) => !stepValid(name));
    if (invalid !== -1) {
      goTo(invalid);
      return;
    }

    const form = new FormData();
    for (const [field, value] of Object.entries(idInfo)) {
      const text = field === 'idNumber' ? value.replace(/\s/g, '') : value.trim();
      if (text) form.append(field, text);
    }
    if (note.trim()) form.append('note', note.trim());
    form.append('consent', 'true');
    form.append('livenessToken', scan.token);
    for (const kind of ['businessLicense', 'workplacePhoto', 'idFront', 'idBack']) {
      if (images[kind]?.file) form.append(kind, images[kind].file);
    }
    scan.blobs.forEach((blob, i) => form.append('selfies', blob, `selfie-${i + 1}.jpg`));

    setSubmitting(true);
    setProgress(0);
    setIssues([]);
    setApiError(null);
    try {
      await employerApi.submitVerification(form, setProgress);
      toast.success(t.submitted);
      onSubmitted();
    } catch (error) {
      // Phiên quét khuôn mặt chỉ dùng một lần → sau khi gửi thất bại phải quét lại
      resetFace();
      if (error.code === 'VERIFICATION_CHECK_FAILED') {
        const list = error.data?.issues ?? [{ key: 'unknown', message: error.message }];
        setIssues(list);
        goTo(STEPS.indexOf(stepOfIssue(list[0].key)));
      } else if (error.data?.errors) {
        setIssues(Object.entries(error.data.errors).map(([key, message]) => ({ key, message })));
        goTo(STEPS.indexOf('identity'));
      } else {
        setApiError(error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const name = STEPS[step];
  const upload = (kind, label, hint, required = true) => (
    <ImageUploadField
      key={kind}
      kind={kind}
      label={label}
      hint={hint}
      value={images[kind] ?? null}
      onChange={setImage(kind)}
      error={showErrors[name] ? imageError(kind, required) : ''}
    />
  );
  const computedExpiry = computeIdExpiry(idInfo.dob, idInfo.issuedAt);
  const i = t.identity;

  return (
    <div ref={topRef}>
      <Stepper current={step} maxReached={maxReached} onSelect={goTo} />

      {issues.length > 0 && (
        <div className="alert alert-danger" role="alert">
          <div className="fw-semibold mb-1">
            <i className="bi bi-x-octagon-fill me-2" aria-hidden="true" />
            {t.failedTitle}
          </div>
          <ul className="mb-1 ps-4">
            {issues.map((issue) => (
              <li key={`${issue.key}-${issue.message}`}>{issue.message}</li>
            ))}
          </ul>
          <div className="small">{t.failedAction}</div>
        </div>
      )}
      <ApiErrorAlert error={apiError} />

      <div className="small text-body-secondary">{t.stepOf(step + 1, STEPS.length)}</div>
      <h2 className="h5 fw-semibold mb-3">{t.steps[name]}</h2>

      {name === 'license' && (
        <div className="row g-3">
          <div className="col-lg-6">
            <section className="card h-100">
              <div className="card-body">
                {upload('businessLicense', t.documents.businessLicense[employerType] ?? t.documents.businessLicense.company, t.documents.businessLicenseHint)}
                {upload('workplacePhoto', t.documents.workplacePhotoOptional, t.documents.workplacePhotoHint, false)}
              </div>
            </section>
          </div>
          <div className="col-lg-6">
            <LicenseResultPanel value={licenseValue} />
          </div>
        </div>
      )}

      {name === 'identity' && (
        <>
          <div className="form-check mb-3">
            <input
              id={consentId}
              type="checkbox"
              className={`form-check-input ${showErrors.identity && !consent ? 'is-invalid' : ''}`}
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <label className="form-check-label small" htmlFor={consentId}>
              {t.consent}
            </label>
            {showErrors.identity && !consent && <div className="invalid-feedback">{v8n.consentRequired}</div>}
          </div>

          <div className="row g-3">
            <div className="col-lg-5">
              <section className="card mb-3">
                <div className="card-body pb-0">
                  {upload('idFront', `1. ${t.documents.idFront}`, t.documents.idFrontHint)}
                  {upload('idBack', `2. ${t.documents.idBack}`, t.documents.idBackHint)}
                </div>
              </section>
              <section className="card">
                <div className="card-body">
                  <h3 className="h6 fw-semibold">3. {t.face.title}</h3>
                  <p className="small text-body-secondary mb-2">{t.face.intro}</p>
                  <ul className="small text-body-secondary mb-3">
                    {t.face.tips.map((tip) => (
                      <li key={tip}>{tip}</li>
                    ))}
                  </ul>
                  {!frontReady && <p className="small text-body-secondary">{i.frontRequiredForFace}</p>}
                  {faceNotice && <div className="alert alert-warning py-2 small">{faceNotice}</div>}
                  <FaceScan
                    value={scan}
                    onChange={handleScan}
                    disabled={!consent || !frontReady || submitting || face.status === 'checking'}
                  />
                  {showErrors.identity && !faceOk && face.status !== 'checking' && (
                    <div className="small text-danger mt-2" role="alert">
                      {v8n.faceRequired}
                    </div>
                  )}
                </div>
              </section>
            </div>

            <div className="col-lg-7">
              <IdentityResultPanels
                values={idInfo}
                onChange={setIdField}
                errors={showErrors.identity ? idErrors : {}}
                computedExpiry={computedExpiry}
                autoFilled={autoFilled}
              />
              <FaceResultPanel
                status={faceStatus}
                similarity={face.similarity}
                message={face.status === 'failed' ? face.message : ''}
                licenseRepresentative={licenseRep}
                licenseMatch={licenseMatch}
                idPhotoUrl={images.idFront?.previewUrl ?? null}
                selfieUrl={selfieUrl}
              />
            </div>
          </div>
        </>
      )}

      {name === 'review' && (
        <>
          <p className="text-body-secondary">{t.review.intro}</p>
          <div className="row g-3">
            <div className="col-lg-6">
              <LicenseResultPanel value={licenseValue} />
            </div>
            <div className="col-lg-6">
              <section className="card mb-3">
                <div className="card-body">
                  <h3 className="h6 fw-semibold mb-2">{t.review.identity}</h3>
                  <ReadRow label={i.idNumber}>{idInfo.idNumber}</ReadRow>
                  <ReadRow label={i.fullName}>{idInfo.representativeName}</ReadRow>
                  <ReadRow label={i.dob}>{formatDate(idInfo.dob)}</ReadRow>
                  <ReadRow label={i.gender}>{idInfo.gender}</ReadRow>
                  <ReadRow label={i.residence}>{idInfo.residence}</ReadRow>
                  <ReadRow label={i.hometown}>{idInfo.hometown}</ReadRow>
                  <ReadRow label={i.expiresAt}>
                    {idInfo.expiresAt || computedExpiry ? formatDate(idInfo.expiresAt || computedExpiry) : vi.adminVerification.fields.noExpiry}
                  </ReadRow>
                  <ReadRow label={i.issuedBy}>{idInfo.issuedBy || '—'}</ReadRow>
                  <ReadRow label={i.issuedAt}>{formatDate(idInfo.issuedAt)}</ReadRow>
                </div>
              </section>
              <FaceResultPanel
                status={faceStatus}
                similarity={face.similarity}
                licenseRepresentative={licenseRep}
                licenseMatch={licenseMatch}
                idPhotoUrl={images.idFront?.previewUrl ?? null}
                selfieUrl={selfieUrl}
              />
            </div>
          </div>

          <label htmlFor={noteId} className="form-label fw-medium mt-4">
            {t.note} {vi.employerProfile.optional}
          </label>
          <textarea
            id={noteId}
            className="form-control"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            style={{ maxWidth: 720 }}
          />
        </>
      )}

      <div className="d-flex flex-wrap align-items-center gap-2 mt-4">
        {step > 0 && (
          <button type="button" className="btn btn-outline-secondary" onClick={() => goTo(step - 1)} disabled={submitting}>
            <i className="bi bi-arrow-left me-1" aria-hidden="true" />
            {t.back}
          </button>
        )}
        {step < STEPS.length - 1 ? (
          <button type="button" className="btn btn-primary" onClick={next}>
            {t.next}
            <i className="bi bi-arrow-right ms-1" aria-hidden="true" />
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={submit} disabled={submitting} aria-busy={submitting}>
            {submitting && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {t.submit}
          </button>
        )}
        {submitting && (
          <span className="small text-body-secondary" aria-live="polite">
            {progress < 100 ? t.uploading(progress) : t.submitting}
          </span>
        )}
        {showErrors[name] && !stepValid(name) && name === 'license' && !imageReady(images.businessLicense) && (
          <span className="small text-danger">{v8n.licenseRequired}</span>
        )}
      </div>
    </div>
  );
}
