import { useEffect, useId, useState } from 'react';
import * as recruitmentApi from '../../../api/recruitmentApi';
import FormDialog from '../../../components/common/FormDialog';
import vi from '../../../i18n/vi';

const t = vi.recruit.offerForm;
const TYPES = ['hourly', 'daily', 'monthly', 'negotiable'];

const pad = (n) => String(n).padStart(2, '0');
const dayFromNow = (n) => {
  const d = new Date(Date.now() + n * 86400000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * Gửi đề nghị nhận việc cho một hồ sơ.
 * @param {{ show: boolean, applicationId: number, job?: object, onClose: () => void, onSaved: () => void }} props
 * job: { salaryType, salaryMin, scheduleSummary } để điền sẵn từ tin
 */
export default function OfferDialog({ show, applicationId, job, onClose, onSaved }) {
  const base = useId();
  const fresh = () => ({
    startDate: dayFromNow(7),
    salaryType: job?.salaryType ?? 'hourly',
    offeredSalary: job?.salaryMin ? String(job.salaryMin) : '',
    workSchedule: job?.scheduleSummary ?? '',
    message: '',
    expiresAt: dayFromNow(3),
  });
  const [values, setValues] = useState(fresh);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (show) {
      setValues(fresh());
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  const set = (field) => (e) => setValues((prev) => ({ ...prev, [field]: e.target.value }));

  const submit = async () => {
    setBusy(true);
    setErrors({});
    try {
      await recruitmentApi.createOffer(applicationId, {
        ...values,
        offeredSalary: values.salaryType === 'negotiable' ? undefined : Number(values.offeredSalary),
      });
      onSaved();
    } catch (error) {
      setErrors(error.data?.errors ?? { form: error.message });
    } finally {
      setBusy(false);
    }
  };

  const field = (name, label, input) => (
    <div className="mb-3">
      <label htmlFor={`${base}-${name}`} className="form-label fw-medium">
        {label}
      </label>
      {input}
      {errors[name] && <div className="invalid-feedback d-block">{errors[name]}</div>}
    </div>
  );
  const cls = (name, kind = 'form-control') => `${kind} ${errors[name] ? 'is-invalid' : ''}`;

  return (
    <FormDialog show={show} title={t.title} submitLabel={t.submit} onSubmit={submit} onClose={onClose} busy={busy} tone="success">
      {errors.form && <div className="alert alert-danger py-2 small">{errors.form}</div>}
      <div className="row g-2">
        <div className="col-6">
          {field('startDate', t.startDate, <input id={`${base}-startDate`} type="date" min={dayFromNow(0)} className={cls('startDate')} value={values.startDate} onChange={set('startDate')} />)}
        </div>
        <div className="col-6">
          {field('expiresAt', t.expiresAt, <input id={`${base}-expiresAt`} type="date" min={dayFromNow(1)} max={dayFromNow(14)} className={cls('expiresAt')} value={values.expiresAt} onChange={set('expiresAt')} />)}
        </div>
      </div>
      <p className="form-text mt-n2 mb-3">{t.expiresHint}</p>
      <div className="row g-2">
        <div className="col-6">
          {field(
            'salaryType',
            t.salaryType,
            <select id={`${base}-salaryType`} className={cls('salaryType', 'form-select')} value={values.salaryType} onChange={set('salaryType')}>
              {TYPES.map((type) => (
                <option key={type} value={type}>
                  {vi.jobBoard.salaryTypes[type]}
                </option>
              ))}
            </select>,
          )}
        </div>
        {values.salaryType !== 'negotiable' && (
          <div className="col-6">
            {field(
              'offeredSalary',
              `${t.offeredSalary} (${vi.jobBoard.salaryUnitShort[values.salaryType]})`,
              <input id={`${base}-offeredSalary`} type="number" min={0} step={1000} className={cls('offeredSalary')} value={values.offeredSalary} onChange={set('offeredSalary')} />,
            )}
          </div>
        )}
      </div>
      <p className="form-text mt-n2 mb-3">{t.salaryNote}</p>
      {field(
        'workSchedule',
        t.workSchedule,
        <input id={`${base}-workSchedule`} className={cls('workSchedule')} maxLength={500} placeholder={t.workSchedulePlaceholder} value={values.workSchedule} onChange={set('workSchedule')} />,
      )}
      {field(
        'message',
        `${t.message} ${vi.recruit.optional}`,
        <textarea id={`${base}-message`} className={cls('message')} rows={3} maxLength={2000} value={values.message} onChange={set('message')} />,
      )}
    </FormDialog>
  );
}
