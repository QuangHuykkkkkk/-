import { useEffect, useId, useState } from 'react';
import * as recruitmentApi from '../../api/recruitmentApi';
import useAuth from '../../hooks/useAuth';
import vi from '../../i18n/vi';
import FormDialog from '../common/FormDialog';

const t = vi.recruit.apply;

/**
 * Hộp thoại ứng tuyển của sinh viên.
 * @param {{ show: boolean, job: { id: number, title: string }, onClose: () => void, onApplied: () => void }} props
 */
export default function ApplyDialog({ show, job, onClose, onApplied }) {
  const { user } = useAuth();
  const base = useId();
  const [values, setValues] = useState({ fullName: '', phone: '', school: '', major: '', yearOfStudy: '', coverLetter: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (show) {
      setValues((prev) => ({ ...prev, fullName: prev.fullName || (user?.displayName !== user?.email?.split('@')[0] ? user?.displayName : '') || '' }));
      setErrors({});
    }
  }, [show, user]);

  const set = (field) => (e) => setValues((prev) => ({ ...prev, [field]: e.target.value }));

  const submit = async () => {
    setBusy(true);
    setErrors({});
    try {
      await recruitmentApi.applyJob(job.id, { ...values, yearOfStudy: values.yearOfStudy || undefined });
      onApplied();
    } catch (error) {
      setErrors(error.data?.errors ?? { form: error.message });
    } finally {
      setBusy(false);
    }
  };

  const input = (name, label, props = {}) => (
    <div className="mb-3">
      <label htmlFor={`${base}-${name}`} className="form-label fw-medium">
        {label}
      </label>
      <input id={`${base}-${name}`} className={`form-control ${errors[name] ? 'is-invalid' : ''}`} value={values[name]} onChange={set(name)} {...props} />
      {errors[name] && <div className="invalid-feedback">{errors[name]}</div>}
    </div>
  );

  return (
    <FormDialog show={show} title={`${t.title}: ${job.title}`} submitLabel={t.submit} onSubmit={submit} onClose={onClose} busy={busy}>
      <p className="small text-body-secondary">{t.intro}</p>
      {errors.form && <div className="alert alert-danger py-2 small">{errors.form}</div>}
      {input('fullName', t.fullName, { autoComplete: 'name', maxLength: 100, required: true })}
      {input('phone', t.phone, { type: 'tel', autoComplete: 'tel', inputMode: 'tel', maxLength: 15, required: true })}
      <div className="row g-2">
        <div className="col-sm-8">{input('school', t.school, { maxLength: 150 })}</div>
        <div className="col-sm-4">
          <div className="mb-3">
            <label htmlFor={`${base}-year`} className="form-label fw-medium">
              {t.year}
            </label>
            <select id={`${base}-year`} className="form-select" value={values.yearOfStudy} onChange={set('yearOfStudy')}>
              <option value="">{t.yearPlaceholder}</option>
              {[1, 2, 3, 4, 5, 6].map((y) => (
                <option key={y} value={y}>
                  {vi.recruit.candidates.year(y)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
      {input('major', t.major, { maxLength: 150 })}
      <label htmlFor={`${base}-cover`} className="form-label fw-medium">
        {t.coverLetter}
      </label>
      <textarea
        id={`${base}-cover`}
        className={`form-control ${errors.coverLetter ? 'is-invalid' : ''}`}
        rows={4}
        maxLength={2000}
        placeholder={t.coverLetterPlaceholder}
        value={values.coverLetter}
        onChange={set('coverLetter')}
      />
      <div className="form-text text-end">{values.coverLetter.length}/2000</div>
    </FormDialog>
  );
}
