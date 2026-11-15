import { useEffect, useId, useState } from 'react';
import * as recruitmentApi from '../../../api/recruitmentApi';
import FormDialog from '../../../components/common/FormDialog';
import vi from '../../../i18n/vi';

const t = vi.recruit.interviewForm;
const MODES = ['offline', 'online', 'phone'];

const pad = (n) => String(n).padStart(2, '0');
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Giá trị mặc định: lịch đang có (dời lịch) hoặc 9:00 ngày mai (hẹn mới) */
const initial = (interview, defaultLocation) => {
  if (interview) {
    const at = new Date(interview.scheduledAt);
    return {
      date: localDate(at),
      time: localTime(at),
      durationMinutes: interview.durationMinutes,
      mode: interview.mode,
      location: interview.location ?? '',
      meetingUrl: interview.meetingUrl ?? '',
      note: interview.note ?? '',
    };
  }
  const tomorrow = new Date(Date.now() + 86400000);
  return { date: localDate(tomorrow), time: '09:00', durationMinutes: 30, mode: 'offline', location: defaultLocation ?? '', meetingUrl: '', note: '' };
};

/**
 * Hẹn phỏng vấn (applicationId) hoặc dời lịch (interview).
 * @param {{ show: boolean, applicationId?: number, interview?: object, defaultLocation?: string, onClose: () => void, onSaved: (interview: object) => void }} props
 */
export default function InterviewDialog({ show, applicationId, interview, defaultLocation, onClose, onSaved }) {
  const base = useId();
  const [values, setValues] = useState(() => initial(interview, defaultLocation));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (show) {
      setValues(initial(interview, defaultLocation));
      setErrors({});
    }
  }, [show, interview, defaultLocation]);

  const set = (field) => (e) => setValues((prev) => ({ ...prev, [field]: e.target.value }));

  const submit = async () => {
    setBusy(true);
    setErrors({});
    const payload = {
      scheduledAt: new Date(`${values.date}T${values.time}`).toISOString(),
      durationMinutes: Number(values.durationMinutes),
      mode: values.mode,
      location: values.location,
      meetingUrl: values.meetingUrl,
      note: values.note,
    };
    try {
      const saved = interview ? await recruitmentApi.updateInterview(interview.id, payload) : await recruitmentApi.createInterview(applicationId, payload);
      onSaved(saved);
    } catch (error) {
      setErrors(error.data?.errors ?? { form: error.message });
    } finally {
      setBusy(false);
    }
  };

  const err = (field) => errors[field] && <div className="invalid-feedback d-block">{errors[field]}</div>;

  return (
    <FormDialog
      show={show}
      title={interview ? t.editTitle : t.createTitle}
      submitLabel={interview ? t.submitEdit : t.submitCreate}
      onSubmit={submit}
      onClose={onClose}
      busy={busy}
    >
      {interview && <p className="small text-body-secondary">{t.editNote}</p>}
      {errors.form && <div className="alert alert-danger py-2 small">{errors.form}</div>}
      <div className="row g-2 mb-1">
        <div className="col-6">
          <label htmlFor={`${base}-date`} className="form-label fw-medium">
            {t.date}
          </label>
          <input id={`${base}-date`} type="date" className={`form-control ${errors.scheduledAt ? 'is-invalid' : ''}`} value={values.date} onChange={set('date')} />
        </div>
        <div className="col-3">
          <label htmlFor={`${base}-time`} className="form-label fw-medium">
            {t.time}
          </label>
          <input id={`${base}-time`} type="time" step={300} className={`form-control ${errors.scheduledAt ? 'is-invalid' : ''}`} value={values.time} onChange={set('time')} />
        </div>
        <div className="col-3">
          <label htmlFor={`${base}-duration`} className="form-label fw-medium">
            {t.duration}
          </label>
          <select id={`${base}-duration`} className="form-select" value={values.durationMinutes} onChange={set('durationMinutes')}>
            {t.durations.map((m) => (
              <option key={m} value={m}>
                {t.minutes(m)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {err('scheduledAt')}

      <fieldset className="mt-3">
        <legend className="form-label fw-medium fs-6">{t.mode}</legend>
        <div className="d-flex flex-wrap gap-3">
          {MODES.map((mode) => (
            <div className="form-check" key={mode}>
              <input
                id={`${base}-mode-${mode}`}
                type="radio"
                name={`${base}-mode`}
                className="form-check-input"
                value={mode}
                checked={values.mode === mode}
                onChange={set('mode')}
              />
              <label className="form-check-label" htmlFor={`${base}-mode-${mode}`}>
                {vi.recruit.modes[mode]}
              </label>
            </div>
          ))}
        </div>
      </fieldset>

      {values.mode === 'offline' && (
        <div className="mt-3">
          <label htmlFor={`${base}-location`} className="form-label fw-medium">
            {t.location}
          </label>
          <input id={`${base}-location`} className={`form-control ${errors.location ? 'is-invalid' : ''}`} maxLength={255} placeholder={t.locationPlaceholder} value={values.location} onChange={set('location')} />
          {err('location')}
        </div>
      )}
      {values.mode === 'online' && (
        <div className="mt-3">
          <label htmlFor={`${base}-url`} className="form-label fw-medium">
            {t.meetingUrl}
          </label>
          <input id={`${base}-url`} type="url" className={`form-control ${errors.meetingUrl ? 'is-invalid' : ''}`} placeholder="https://meet.google.com/…" value={values.meetingUrl} onChange={set('meetingUrl')} />
          {err('meetingUrl')}
        </div>
      )}

      <div className="mt-3">
        <label htmlFor={`${base}-note`} className="form-label fw-medium">
          {t.note} {vi.employerProfile.optional}
        </label>
        <textarea id={`${base}-note`} className="form-control" rows={2} maxLength={1000} placeholder={t.notePlaceholder} value={values.note} onChange={set('note')} />
        {err('note')}
      </div>
    </FormDialog>
  );
}
