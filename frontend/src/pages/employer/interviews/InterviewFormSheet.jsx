import { useEffect, useId, useRef, useState } from 'react';
import { checkInterviewTime, createInterview, getInterviewDraft, getInterviewSuggestions, updateInterview } from '../../../api/interviewsApi';
import OffcanvasPanel from '../../../components/common/OffcanvasPanel';
import useDebounce from '../../../hooks/useDebounce';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatTime, formatTimeRange, vnDateKey, vnIso } from '../../../utils/format';

const t = vi.interviewForm;
const CUSTOM = 'custom';
const STALE_CODES = ['TRANSITION_NOT_ALLOWED', 'VERSION_CONFLICT', 'INTERVIEW_NOT_EDITABLE'];

const isHttpsUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch {
    return false;
  }
};

const emptyForm = { date: '', start: '', duration: 30, custom: '', mode: 'onsite', address: '', meetingUrl: '', note: '' };

/** Lịch có sẵn → giá trị form */
const formFromInterview = (iv, options) => ({
  date: vnDateKey(iv.startsAt),
  start: formatTime(iv.startsAt),
  duration: options.includes(iv.durationMinutes) ? iv.durationMinutes : CUSTOM,
  custom: options.includes(iv.durationMinutes) ? '' : String(iv.durationMinutes),
  mode: iv.mode === 'online' ? 'online' : 'onsite',
  address: iv.locationAddress ?? '',
  meetingUrl: iv.meetingUrl ?? '',
  note: iv.noteToCandidate ?? '',
});

const minutesOf = (form) => (form.duration === CUSTOM ? Number(form.custom) : form.duration);

/** Kiểm tra phía trình duyệt (server vẫn kiểm tra lại) */
const validate = (form) => {
  const errors = {};
  if (!form.date) errors.date = t.errors.date;
  if (!form.start) errors.start = t.errors.start;
  const minutes = minutesOf(form);
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480) errors.duration = t.errors.duration;
  if (form.date && form.start && new Date(vnIso(form.date, form.start)) <= new Date()) errors.start = t.errors.past;
  if (form.mode === 'onsite' && !form.address.trim()) errors.address = t.errors.address;
  if (form.mode === 'online' && !isHttpsUrl(form.meetingUrl.trim())) errors.meetingUrl = t.errors.url;
  return errors;
};

/** Lỗi 422 của server → khoá trường của form */
const SERVER_FIELD = { startsAt: 'start', endsAt: 'duration', durationMinutes: 'duration', locationAddress: 'address', meetingUrl: 'meetingUrl', noteToCandidate: 'note', mode: 'mode' };

function FieldError({ id, message }) {
  return message ? (
    <div id={id} className="invalid-feedback d-block">
      {message}
    </div>
  ) : null;
}

/**
 * Form hẹn / sửa lịch phỏng vấn (Offcanvas bên phải).
 * @param {object} props
 * @param {boolean} props.open
 * @param {number} props.applicationId
 * @param {object|null} [props.interview]  Có thì là sửa lịch (cần version mới nhất)
 * @param {() => void} props.onClose
 * @param {(result: object) => void} props.onSaved   Kết quả POST / PUT
 * @param {() => void} [props.onStale]               409: dữ liệu vừa đổi ở nơi khác
 * @param {(interview: object) => void} [props.onCancelInterview]  Nút "Huỷ lịch" khi sửa
 */
export default function InterviewFormSheet({ open, applicationId, interview = null, onClose, onSaved, onStale, onCancelInterview }) {
  const baseId = useId();
  const toast = useToast();
  const [draft, setDraft] = useState({ data: null, error: null });
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [suggestions, setSuggestions] = useState(null);
  const [warnings, setWarnings] = useState({ list: [], checking: false });
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const editing = Boolean(interview);

  // Mở form → lấy dữ liệu hẹn (vòng, địa chỉ tin, mẫu ghi chú, gợi ý)
  useEffect(() => {
    if (!open || !applicationId) return undefined;
    let active = true;
    setDraft({ data: null, error: null });
    setErrors({});
    setWarnings({ list: [], checking: false });
    getInterviewDraft(applicationId)
      .then((data) => {
        if (!active) return;
        setDraft({ data, error: null });
        setSuggestions(data.suggestions);
        setForm(interview ? formFromInterview(interview, data.durationOptions) : { ...emptyForm, address: data.defaultAddress ?? '' });
      })
      .catch((error) => active && setDraft({ data: null, error }));
    return () => {
      active = false;
    };
  }, [open, applicationId, interview]);

  const minutes = minutesOf(form);
  const validMinutes = Number.isInteger(minutes) && minutes >= 5 && minutes <= 480;
  const startsAt = vnIso(form.date, form.start);
  const endsAt = startsAt && validMinutes ? new Date(new Date(startsAt).getTime() + minutes * 60_000) : null;

  // Đổi thời lượng → gợi ý lại khung giờ có đủ chỗ
  const debouncedMinutes = useDebounce(validMinutes ? minutes : null, 400);
  useEffect(() => {
    if (!open || !draft.data || !debouncedMinutes || debouncedMinutes === 30) {
      if (draft.data && debouncedMinutes === 30) setSuggestions(draft.data.suggestions);
      return undefined;
    }
    let active = true;
    getInterviewSuggestions(applicationId, { days: 7, duration: debouncedMinutes })
      .then((list) => active && setSuggestions(list))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, draft.data, debouncedMinutes, applicationId]);

  // Cảnh báo mềm: ngoài lịch rảnh / trùng lịch khác (server tính)
  const checkKey = startsAt && endsAt && endsAt > new Date() ? `${startsAt}|${minutes}` : '';
  const debouncedCheck = useDebounce(checkKey, 450);
  useEffect(() => {
    if (!open || !debouncedCheck) {
      setWarnings({ list: [], checking: false });
      return undefined;
    }
    const [s, m] = debouncedCheck.split('|');
    let active = true;
    setWarnings((w) => ({ ...w, checking: true }));
    checkInterviewTime(applicationId, { startsAt: s, duration: m, ...(interview && { excludeInterviewId: interview.id }) })
      .then((r) => active && setWarnings({ list: r.warnings ?? [], checking: false }))
      .catch(() => active && setWarnings({ list: [], checking: false }));
    return () => {
      active = false;
    };
  }, [open, debouncedCheck, applicationId, interview]);

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      Object.keys(patch).forEach((k) => delete next[k === 'custom' ? 'duration' : k]);
      return next;
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busyRef.current) return; // chống bấm hai lần
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`${baseId}-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    const payload = {
      startsAt,
      durationMinutes: minutes,
      mode: form.mode,
      locationAddress: form.mode === 'onsite' ? form.address.trim() : '',
      meetingUrl: form.mode === 'online' ? form.meetingUrl.trim() : '',
      noteToCandidate: form.note.trim(),
    };
    busyRef.current = true;
    setBusy(true);
    try {
      const result = editing
        ? await updateInterview(interview.id, { ...payload, version: interview.version })
        : await createInterview({ ...payload, applicationId });
      toast.success(editing ? t.updated : t.created(draft.data.candidate.name));
      onSaved?.(result);
    } catch (err) {
      const fields = err?.data?.fields;
      if (err?.status === 422 && fields) {
        setErrors(Object.fromEntries(Object.entries(fields).map(([k, v]) => [SERVER_FIELD[k] ?? k, v])));
      } else if (STALE_CODES.includes(err?.code)) {
        toast.error(err.code === 'TRANSITION_NOT_ALLOWED' ? t.notAllowed : vi.applicants.changed);
        onStale?.();
      } else {
        toast.error(err?.message || vi.errors.generic);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const d = draft.data;
  const fieldProps = (key) => ({
    id: `${baseId}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${baseId}-${key}-error` : undefined,
  });
  const formId = `${baseId}-form`;

  const footer = d && (
    <>
      {editing && onCancelInterview && interview.allowedActions?.includes('cancel') && (
        <button type="button" className="btn btn-outline-danger me-auto" onClick={() => onCancelInterview(interview)} disabled={busy}>
          {t.cancelInterview}
        </button>
      )}
      <button type="button" className={`btn btn-outline-secondary ${editing ? '' : 'ms-auto'}`} onClick={onClose} disabled={busy}>
        {vi.common.cancel}
      </button>
      <button type="submit" form={formId} className="btn btn-primary" disabled={busy}>
        {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
        {editing ? t.submitEdit : t.submitCreate}
      </button>
    </>
  );

  let body;
  if (draft.error) {
    body = <div className="alert alert-danger">{draft.error.message || t.loadError}</div>;
  } else if (!d) {
    body = (
      <div className="placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="placeholder w-100 rounded d-block mb-3" style={{ height: 56 }} />
        ))}
      </div>
    );
  } else {
    body = (
      <form id={formId} onSubmit={submit} noValidate>
        <fieldset disabled={busy} className="min-w-0 d-grid gap-3">
          {editing && (
            <div className="alert alert-info small mb-0" role="status">
              <i className="bi bi-info-circle me-1" aria-hidden="true" />
              {t.editNotice}
            </div>
          )}

          <dl className="row small mb-0 g-1">
            <dt className="col-4 fw-normal text-body-secondary">{t.candidate}</dt>
            <dd className="col-8 mb-0 fw-semibold">{d.candidate.name}</dd>
            <dt className="col-4 fw-normal text-body-secondary">{t.job}</dt>
            <dd className="col-8 mb-0">{d.job.title}</dd>
            <dt className="col-4 fw-normal text-body-secondary">{t.roundLabel}</dt>
            <dd className="col-8 mb-0">
              <span className="badge rounded-pill badge-soft badge-soft-info">{t.round(editing ? interview.roundNo : d.roundNo)}</span>
            </dd>
          </dl>

          <div>
            <div className="fw-semibold small mb-1">{t.suggestions}</div>
            {suggestions?.length ? (
              <div className="d-flex flex-wrap gap-2">
                {suggestions.map((s) => {
                  const key = vnDateKey(s.startsAt);
                  const time = formatTime(s.startsAt);
                  const active = form.date === key && form.start === time;
                  return (
                    <button
                      key={s.startsAt}
                      type="button"
                      className={`btn btn-sm rounded-pill interview-suggestion ${active ? 'btn-primary' : 'btn-outline-primary'}`}
                      aria-pressed={active}
                      aria-label={t.pickSuggestion(s.label ?? formatTimeRange(s.startsAt, s.endsAt))}
                      onClick={() => set({ date: key, start: time })}
                    >
                      {s.label ?? formatTimeRange(s.startsAt, s.endsAt)}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="small text-body-secondary mb-0">{t.noSuggestions}</p>
            )}
          </div>

          <div className="row g-2">
            <div className="col-6">
              <label htmlFor={`${baseId}-date`} className="form-label small fw-semibold mb-1">
                {t.date}
              </label>
              <input
                type="date"
                className={`form-control ${errors.date ? 'is-invalid' : ''}`}
                min={vnDateKey(new Date())}
                value={form.date}
                onChange={(e) => set({ date: e.target.value })}
                {...fieldProps('date')}
              />
              <FieldError id={`${baseId}-date-error`} message={errors.date} />
            </div>
            <div className="col-6">
              <label htmlFor={`${baseId}-start`} className="form-label small fw-semibold mb-1">
                {t.start}
              </label>
              <input
                type="time"
                step={300}
                className={`form-control ${errors.start ? 'is-invalid' : ''}`}
                value={form.start}
                onChange={(e) => set({ start: e.target.value })}
                {...fieldProps('start')}
              />
              <FieldError id={`${baseId}-start-error`} message={errors.start} />
            </div>
          </div>

          <fieldset>
            <legend className="form-label small fw-semibold mb-1 fs-6">{t.duration}</legend>
            <div className="d-flex flex-wrap gap-2 align-items-center">
              {[...d.durationOptions, CUSTOM].map((opt) => (
                <div key={opt}>
                  <input
                    type="radio"
                    className="btn-check"
                    name={`${baseId}-duration`}
                    id={`${baseId}-d-${opt}`}
                    checked={form.duration === opt}
                    onChange={() => set({ duration: opt })}
                  />
                  <label className="btn btn-sm btn-outline-primary" htmlFor={`${baseId}-d-${opt}`}>
                    {opt === CUSTOM ? t.custom : t.minutes(opt)}
                  </label>
                </div>
              ))}
              {form.duration === CUSTOM && (
                <div className="input-group input-group-sm" style={{ maxWidth: 140 }}>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    step={5}
                    className={`form-control ${errors.duration ? 'is-invalid' : ''}`}
                    aria-label={t.customMinutes}
                    value={form.custom}
                    onChange={(e) => set({ custom: e.target.value === '' ? '' : Number(e.target.value) })}
                    {...fieldProps('duration')}
                  />
                  <span className="input-group-text">{t.minutesUnit}</span>
                </div>
              )}
            </div>
            <FieldError id={`${baseId}-duration-error`} message={errors.duration} />
            {endsAt && (
              <div className="form-text" aria-live="polite">
                <i className="bi bi-clock me-1" aria-hidden="true" />
                {t.endsAt(formatTime(endsAt))}
              </div>
            )}
          </fieldset>

          <div aria-live="polite">
            {warnings.checking && <div className="small text-body-secondary">{t.checking}</div>}
            {!warnings.checking && warnings.list.length > 0 && (
              <div className="alert alert-warning small py-2 mb-0">
                <ul className="list-unstyled mb-0 d-grid gap-1">
                  {warnings.list.map((w, i) => (
                    <li key={`${w.code}-${i}`}>
                      <i className="bi bi-exclamation-triangle me-1" aria-hidden="true" />
                      {w.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <fieldset>
            <legend className="form-label small fw-semibold mb-1 fs-6">{t.mode}</legend>
            <div className="d-flex gap-3">
              {['onsite', 'online'].map((m) => (
                <div className="form-check" key={m}>
                  <input
                    className="form-check-input"
                    type="radio"
                    name={`${baseId}-mode`}
                    id={`${baseId}-mode-${m}`}
                    checked={form.mode === m}
                    onChange={() => set({ mode: m })}
                  />
                  <label className="form-check-label" htmlFor={`${baseId}-mode-${m}`}>
                    <i className={`bi ${m === 'online' ? 'bi-camera-video' : 'bi-geo-alt'} me-1`} aria-hidden="true" />
                    {t.modes[m]}
                  </label>
                </div>
              ))}
            </div>
          </fieldset>

          {form.mode === 'onsite' ? (
            <div>
              <label htmlFor={`${baseId}-address`} className="form-label small fw-semibold mb-1">
                {t.address} <span className="text-danger">*</span>
              </label>
              <input
                className={`form-control ${errors.address ? 'is-invalid' : ''}`}
                maxLength={255}
                value={form.address}
                onChange={(e) => set({ address: e.target.value })}
                {...fieldProps('address')}
              />
              <FieldError id={`${baseId}-address-error`} message={errors.address} />
              <div className="form-text">{t.addressHint}</div>
            </div>
          ) : (
            <div>
              <label htmlFor={`${baseId}-meetingUrl`} className="form-label small fw-semibold mb-1">
                {t.meetingUrl} <span className="text-danger">*</span>
              </label>
              <input
                type="url"
                inputMode="url"
                className={`form-control ${errors.meetingUrl ? 'is-invalid' : ''}`}
                placeholder="https://"
                maxLength={500}
                value={form.meetingUrl}
                onChange={(e) => set({ meetingUrl: e.target.value })}
                {...fieldProps('meetingUrl')}
              />
              <FieldError id={`${baseId}-meetingUrl-error`} message={errors.meetingUrl} />
              <div className="form-text">{t.meetingUrlHint}</div>
            </div>
          )}

          <div>
            <label htmlFor={`${baseId}-note`} className="form-label small fw-semibold mb-1">
              {t.note}
            </label>
            <div className="d-flex flex-wrap gap-1 mb-2" role="group" aria-label={t.templates}>
              {d.noteTemplates.map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  className="btn btn-sm btn-light border rounded-pill"
                  onClick={() => set({ note: form.note.includes(tpl) ? form.note : `${form.note.trim()} ${tpl}`.trim() })}
                >
                  + {tpl}
                </button>
              ))}
            </div>
            <textarea
              className={`form-control ${errors.note ? 'is-invalid' : ''}`}
              rows={3}
              maxLength={1000}
              placeholder={t.notePlaceholder}
              value={form.note}
              onChange={(e) => set({ note: e.target.value })}
              {...fieldProps('note')}
            />
            <FieldError id={`${baseId}-note-error`} message={errors.note} />
          </div>

          <p className="small text-body-secondary mb-0">
            <i className="bi bi-bell me-1" aria-hidden="true" />
            {d.info}
          </p>
        </fieldset>
      </form>
    );
  }

  return (
    <OffcanvasPanel open={open} onClose={onClose} busy={busy} title={editing ? t.titleEdit : t.titleCreate} className="interview-form-sheet" footer={footer}>
      {body}
    </OffcanvasPanel>
  );
}
