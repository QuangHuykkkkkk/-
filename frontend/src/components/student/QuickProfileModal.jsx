import { useEffect, useId, useState } from 'react';
import { getStudentProfile, replaceAvailability, updateBasic, updateEducation } from '../../api/studentApi';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { fromApiSlots, STUDENT_PRESETS, summaryText, toApiSlots } from '../../utils/availability';
import { getFieldErrors, isVersionConflict } from '../../utils/apiErrors';
import { basicPayload } from '../../utils/studentProfile';
import { validateText, validateVnPhone } from '../../utils/validators';
import AppModal from '../common/AppModal';
import WeekGrid from '../common/WeekGrid';
import SchoolInput from './SchoolInput';

const t = vi.quickProfile;
const f = vi.studentProfile.fields;
const STEPS = 3;

/**
 * Hồ sơ nhanh 3 bước: (1) họ tên + SĐT (2) trường + chuyên ngành (3) lịch rảnh.
 * Toàn màn hình trên điện thoại. Bước 2, 3 có "Bỏ qua bước này". Lưu xong gọi onDone(profile).
 *
 * @param {object} props
 * @param {boolean} props.show
 * @param {() => void} props.onHide
 * @param {(profile: object) => void} props.onDone
 */
export default function QuickProfileModal({ show, onHide, onDone }) {
  const baseId = useId();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [step, setStep] = useState(1);
  const [values, setValues] = useState({ fullName: '', phone: '', schoolName: '', major: '', slots: [] });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(null);

  // Mỗi lần mở: tải hồ sơ mới nhất, bắt đầu từ bước 1
  useEffect(() => {
    if (!show) return undefined;
    let active = true;
    setStep(1);
    setErrors({});
    setLoadError(null);
    getStudentProfile()
      .then((profile) => {
        if (!active) return;
        setData(profile);
        setValues({
          fullName: profile.profile.fullName ?? '',
          phone: profile.profile.phone ?? '',
          schoolName: profile.profile.schoolName ?? '',
          major: profile.profile.major ?? '',
          slots: fromApiSlots(profile.availability?.slots ?? []),
        });
      })
      .catch((err) => active && setLoadError(err));
    return () => {
      active = false;
    };
  }, [show]);

  const set = (field) => (value) => {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const handleError = (err) => {
    if (err?.status === 422) setErrors(getFieldErrors(err));
    else if (isVersionConflict(err)) toast.error(vi.student.conflict);
    else toast.error(err?.message || vi.student.saveFailed);
  };

  const finish = (profile) => {
    toast.success(t.done);
    onDone?.(profile);
  };

  const next = async () => {
    setBusy(true);
    try {
      if (step === 1) {
        const fieldErrors = {
          fullName: validateText(values.fullName, { required: true, max: 100, requiredMessage: vi.validation.fullNameRequired }),
          phone: validateVnPhone(values.phone, true),
        };
        if (Object.values(fieldErrors).some(Boolean)) {
          setErrors(fieldErrors);
          document.getElementById(`${baseId}-${fieldErrors.fullName ? 'name' : 'phone'}`)?.focus();
          return;
        }
        const updated = await updateBasic(basicPayload(data.profile, { fullName: values.fullName.trim(), phone: values.phone.trim() }));
        setData(updated);
        setStep(2);
      } else if (step === 2) {
        const updated = await updateEducation({ schoolName: values.schoolName.trim(), major: values.major.trim(), version: data.profile.version });
        setData(updated);
        setStep(3);
      } else {
        await replaceAvailability(toApiSlots(values.slots));
        finish(await getStudentProfile());
      }
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  };

  const skip = async () => {
    if (step === 2) setStep(3);
    else finish(data);
  };

  const footer = (
    <div className="d-flex flex-wrap gap-2 w-100">
      {step > 1 && (
        <button type="button" className="btn btn-outline-secondary" onClick={() => setStep((s) => s - 1)} disabled={busy}>
          {t.back}
        </button>
      )}
      {step > 1 && (
        <button type="button" className="btn btn-link me-auto" onClick={skip} disabled={busy}>
          {t.skip}
        </button>
      )}
      <button type="button" className={`btn btn-primary ${step === 1 ? 'ms-auto' : ''}`} onClick={next} disabled={busy || !data}>
        {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
        {step === STEPS ? t.finish : t.next}
      </button>
    </div>
  );

  return (
    <AppModal show={show} size="fullscreen-sm-down modal-lg" title={t.title} onHide={onHide} busy={busy} footer={footer}>
      {loadError && (
        <div className="alert alert-danger" role="alert">
          {vi.student.loadError}
        </div>
      )}
      {!data && !loadError && (
        <div className="placeholder-glow" aria-busy="true">
          <span className="placeholder col-8 d-block mb-3" />
          <span className="placeholder col-12 d-block" style={{ height: 38 }} />
        </div>
      )}
      {data && (
        <>
          <div className="d-flex align-items-center gap-2 mb-1">
            <span className="badge text-bg-primary">{t.stepOf(step, STEPS)}</span>
            <h3 className="h6 fw-bold mb-0">{t.steps[step - 1]}</h3>
          </div>
          <div className="progress mb-3" role="progressbar" aria-label={t.stepOf(step, STEPS)} aria-valuenow={step} aria-valuemin={1} aria-valuemax={STEPS} style={{ height: 4 }}>
            <div className="progress-bar" style={{ width: `${(step / STEPS) * 100}%` }} />
          </div>
          {step === 1 && <p className="text-body-secondary small">{t.intro}</p>}

          {step === 1 && (
            <div className="d-grid gap-3">
              <div>
                <label htmlFor={`${baseId}-name`} className="form-label fw-medium">
                  {f.fullName} <span className="text-danger" aria-hidden="true">*</span>
                </label>
                <input
                  id={`${baseId}-name`}
                  className={`form-control ${errors.fullName ? 'is-invalid' : ''}`}
                  value={values.fullName}
                  maxLength={100}
                  autoComplete="name"
                  onChange={(e) => set('fullName')(e.target.value)}
                  aria-invalid={errors.fullName ? true : undefined}
                  aria-describedby={errors.fullName ? `${baseId}-name-error` : undefined}
                />
                {errors.fullName && (
                  <div id={`${baseId}-name-error`} className="invalid-feedback">
                    {errors.fullName}
                  </div>
                )}
              </div>
              <div>
                <label htmlFor={`${baseId}-phone`} className="form-label fw-medium">
                  {f.phone} <span className="text-danger" aria-hidden="true">*</span>
                </label>
                <input
                  id={`${baseId}-phone`}
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  autoComplete="tel"
                  className={`form-control ${errors.phone ? 'is-invalid' : ''}`}
                  value={values.phone}
                  onChange={(e) => set('phone')(e.target.value)}
                  aria-invalid={errors.phone ? true : undefined}
                  aria-describedby={errors.phone ? `${baseId}-phone-error` : undefined}
                />
                {errors.phone && (
                  <div id={`${baseId}-phone-error`} className="invalid-feedback">
                    {errors.phone}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="d-grid gap-3">
              <SchoolInput id={`${baseId}-school`} label={f.schoolName} value={values.schoolName} onChange={set('schoolName')} error={errors.schoolName} />
              <div>
                <label htmlFor={`${baseId}-major`} className="form-label fw-medium">
                  {f.major}
                </label>
                <input id={`${baseId}-major`} className="form-control" value={values.major} maxLength={150} onChange={(e) => set('major')(e.target.value)} />
              </div>
            </div>
          )}

          {step === 3 && (
            <>
              <p className="small text-body-secondary">{t.availabilityHint}</p>
              <WeekGrid
                mode="edit"
                layout="list"
                value={values.slots}
                onChange={set('slots')}
                maxHour={24}
                presets={STUDENT_PRESETS}
                allowOvernight
                label={t.steps[2]}
              />
              <p className="fw-semibold mt-2 mb-0">{summaryText(values.slots)}</p>
            </>
          )}
        </>
      )}
    </AppModal>
  );
}
