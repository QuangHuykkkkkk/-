import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getOfferDraft, previewOffer, sendOffer } from '../../../api/offersApi';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import EmptyState from '../../../components/common/EmptyState';
import MoneyInput from '../../../components/common/MoneyInput';
import PageHeader from '../../../components/common/PageHeader';
import WeekGrid from '../../../components/common/WeekGrid';
import OfferLetter from '../../../components/offers/OfferLetter';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useToast from '../../../hooks/useToast';
import useUnsavedChanges from '../../../hooks/useUnsavedChanges';
import vi from '../../../i18n/vi';
import { fromApiSlots } from '../../../utils/availability';
import { addDaysKey, formatDate, formatSalary, vnDateKey } from '../../../utils/format';
import { newIdempotencyKey } from '../../../utils/studentProfile';
import './Offers.css';

const t = vi.offerForm;
const UNITS = ['hour', 'shift', 'day', 'week', 'month', 'task'];
const FIELDS = ['positionTitle', 'salaryAmount', 'salaryUnit', 'salaryNote', 'workLocation', 'startDate', 'scheduleNote', 'content', 'conditionsNote', 'expiresInDays'];

const formFrom = (prefill, limits) => ({
  positionTitle: prefill.positionTitle ?? '',
  salaryAmount: prefill.salaryAmount ?? null,
  salaryUnit: prefill.salaryUnit ?? 'hour',
  salaryNote: prefill.salaryNote ?? '',
  workLocation: prefill.workLocation ?? '',
  startDate: prefill.startDate && prefill.startDate >= limits.minStartDate ? prefill.startDate : '',
  scheduleNote: prefill.scheduleNote ?? '',
  content: prefill.content ?? '',
  conditionsNote: prefill.conditionsNote ?? '',
  expiresInDays: prefill.expiresInDays ?? limits.expiresInDaysDefault,
});

/** Kiểm tra phía trình duyệt (server kiểm tra lại) */
const validate = (f, minStartDate) => {
  const e = {};
  if (!f.positionTitle.trim()) e.positionTitle = t.errors.positionTitle;
  if (!f.salaryAmount || f.salaryAmount <= 0) e.salaryAmount = t.errors.salaryAmount;
  if (!UNITS.includes(f.salaryUnit)) e.salaryUnit = t.errors.salaryUnit;
  if (!f.workLocation.trim()) e.workLocation = t.errors.workLocation;
  if (!f.startDate || f.startDate < minStartDate) e.startDate = t.errors.startDate;
  if (!f.scheduleNote.trim()) e.scheduleNote = t.errors.scheduleNote;
  if (!f.content.trim()) e.content = t.errors.content;
  return e;
};

/** Cảnh báo mềm ngay khi nhập: lương thấp hơn / khác đơn vị so với tin */
const salaryWarning = (f, job) => {
  if (!job || job.salaryNegotiable || !f.salaryAmount) return null;
  const jobMin = job.salaryMin ?? job.salaryMax;
  if (!jobMin) return null;
  if (f.salaryUnit !== job.salaryUnit) return `Đơn vị lương khác tin đã đăng (${job.salaryText})`;
  if (f.salaryAmount < jobMin) return `Mức lương thấp hơn tin đã đăng (${formatSalary(jobMin, jobMin, job.salaryUnit)})`;
  return null;
};

function Field({ id, label, required, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="form-label fw-semibold mb-1">
        {label}
        {required && (
          <>
            {' '}
            <span className="text-danger" aria-hidden="true">
              *
            </span>
            <span className="visually-hidden">({t.required})</span>
          </>
        )}
      </label>
      {children}
      {error && (
        <div id={`${id}-error`} className="invalid-feedback d-block">
          {error}
        </div>
      )}
      {hint && !error && <div className="form-text">{hint}</div>}
    </div>
  );
}

/** Gửi / sửa đề nghị nhận việc: /ntd/ung-vien/:applicationId/de-nghi */
export default function OfferFormPage() {
  const { applicationId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const baseId = useId();
  const [draft, setDraft] = useState({ data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [form, setForm] = useState(null);
  const [initial, setInitial] = useState(null);
  const [errors, setErrors] = useState({});
  const [step, setStep] = useState('form'); // form | preview
  const [preview, setPreview] = useState(null); // { letter, warnings }
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sent, setSent] = useState(false);
  const keyRef = useRef(null);
  const busyRef = useRef(false);
  const topRef = useRef(null);
  const d = draft.data;
  useDocumentTitle(d ? (d.mode === 'revise' ? t.titleRevise(d.candidate.name, d.nextVersionNo) : t.titleNew(d.candidate.name)) : t.pageTitle);

  useEffect(() => {
    let active = true;
    getOfferDraft(applicationId)
      .then((data) => {
        if (!active) return;
        const f = formFrom(data.prefill, data.limits);
        setDraft({ data, error: null });
        setForm(f);
        setInitial(f);
        setStep('form');
        setPreview(null);
      })
      .catch((error) => active && setDraft({ data: null, error }));
    return () => {
      active = false;
    };
  }, [applicationId, reloadKey]);

  const dirty = useMemo(() => Boolean(form && initial && FIELDS.some((k) => form[k] !== initial[k])), [form, initial]);
  const unsavedDialog = useUnsavedChanges(dirty && !sent);
  const jobSlots = useMemo(() => fromApiSlots(d?.jobSchedules ?? []), [d]);

  const scrollTop = () => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      Object.keys(patch).forEach((k) => delete next[k]);
      return next;
    });
  };

  const payload = () => ({
    positionTitle: form.positionTitle.trim(),
    salaryAmount: form.salaryAmount,
    salaryUnit: form.salaryUnit,
    salaryNote: form.salaryNote.trim(),
    workLocation: form.workLocation.trim(),
    startDate: form.startDate,
    scheduleNote: form.scheduleNote.trim(),
    content: form.content.trim(),
    conditionsNote: form.conditionsNote.trim(),
    expiresInDays: Number(form.expiresInDays),
  });

  const showServerFields = (err) => {
    const fields = err?.data?.fields;
    if (err?.status === 422 && fields) {
      setErrors(fields);
      setStep('form');
      toast.error(t.fixErrors);
      return true;
    }
    return false;
  };

  const goPreview = async (event) => {
    event.preventDefault();
    if (busyRef.current) return;
    const found = validate(form, d.limits.minStartDate);
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`${baseId}-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await previewOffer(applicationId, payload());
      setPreview(result);
      keyRef.current = newIdempotencyKey(); // một khoá cho mỗi lần gửi nội dung này
      setStep('preview');
      scrollTop();
    } catch (err) {
      if (!showServerFields(err)) toast.error(err?.message || vi.errors.generic);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const send = async () => {
    try {
      await sendOffer(applicationId, { ...payload(), ...(d.mode === 'revise' && d.currentOffer && { replacesOfferId: d.currentOffer.id }) }, keyRef.current);
      setSent(true);
      setConfirming(false);
      toast.success(t.sent(d.candidate.name));
      navigate(`/ntd/ung-vien/${applicationId}`, { state: { skipUnsavedCheck: true } });
    } catch (err) {
      setConfirming(false);
      if (showServerFields(err)) return;
      if (['OFFER_CHANGED', 'TRANSITION_NOT_ALLOWED'].includes(err?.code)) {
        toast.error(t.changed);
        setReloadKey((k) => k + 1);
      } else {
        toast.error(err?.message || vi.errors.generic);
      }
    }
  };

  if (draft.error) {
    return draft.error.status === 404 ? (
      <EmptyState icon="bi-person-x" title={vi.applicantDetail.notFound} action={<Link to="/ntd/tin" className="btn btn-primary">{vi.applicants.backToJobs}</Link>} />
    ) : (
      <div className="alert alert-danger">{draft.error.message || t.loadError}</div>
    );
  }
  if (!d || !form) {
    return (
      <div className="placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="placeholder w-100 rounded d-block mb-3" style={{ height: 72 }} />
        ))}
      </div>
    );
  }

  const revise = d.mode === 'revise';
  const title = revise ? t.titleRevise(d.candidate.name, d.nextVersionNo) : t.titleNew(d.candidate.name);
  const backTo = `/ntd/ung-vien/${applicationId}`;
  const warning = salaryWarning(form, d.job);
  const fp = (key) => ({
    id: `${baseId}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${baseId}-${key}-error` : undefined,
  });
  const expiresDate = addDaysKey(vnDateKey(new Date()), Number(form.expiresInDays));

  return (
    <div ref={topRef} className="offer-form-page">
      <PageHeader
        title={title}
        breadcrumbs={[
          { label: vi.employerMenu.candidates, to: backTo },
          { label: d.candidate.name, to: backTo },
          { label: t.pageTitle },
        ]}
        actions={
          <Link to={backTo} className="btn btn-outline-secondary">
            <i className="bi bi-arrow-left me-1" aria-hidden="true" />
            {t.backToApplicant}
          </Link>
        }
      />

      <ol className="offer-steps list-unstyled d-flex gap-3 mb-3" aria-label={t.pageTitle}>
        {[
          ['form', t.stepForm],
          ['preview', t.stepPreview],
        ].map(([key, label], i) => (
          <li key={key} className={`d-flex align-items-center gap-2 ${step === key ? 'fw-semibold text-primary' : 'text-body-secondary'}`} aria-current={step === key ? 'step' : undefined}>
            <span className={`badge rounded-pill ${step === key ? 'text-bg-primary' : 'text-bg-secondary'}`}>{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      {!d.canSend && <div className="alert alert-danger">{t.cannotSend}</div>}
      {revise && (
        <div className="alert alert-warning d-flex gap-2" role="alert">
          <i className="bi bi-exclamation-triangle-fill" aria-hidden="true" />
          <span>{d.notes?.revise ?? t.reviseWarning}</span>
        </div>
      )}

      {step === 'form' ? (
        <form onSubmit={goPreview} noValidate>
          <fieldset disabled={busy || !d.canSend} className="min-w-0">
            <div className="row g-4">
              <div className="col-lg-8 d-grid gap-3">
                {!revise && <p className="small text-body-secondary mb-0">{t.prefillNote}</p>}
                <Field id={`${baseId}-positionTitle`} label={t.position} required error={errors.positionTitle}>
                  <input className={`form-control ${errors.positionTitle ? 'is-invalid' : ''}`} maxLength={200} value={form.positionTitle} onChange={(e) => set({ positionTitle: e.target.value })} {...fp('positionTitle')} />
                </Field>

                <div className="row g-2">
                  <div className="col-sm-7">
                    <Field id={`${baseId}-salaryAmount`} label={t.salary} required error={errors.salaryAmount} hint={d.job.salaryText ? t.jobSalary(d.job.salaryText) : undefined}>
                      <MoneyInput value={form.salaryAmount} onValueChange={(v) => set({ salaryAmount: v })} className={errors.salaryAmount ? 'is-invalid' : ''} {...fp('salaryAmount')} />
                    </Field>
                  </div>
                  <div className="col-sm-5">
                    <Field id={`${baseId}-salaryUnit`} label={t.salaryUnit} required error={errors.salaryUnit}>
                      <select className={`form-select ${errors.salaryUnit ? 'is-invalid' : ''}`} value={form.salaryUnit} onChange={(e) => set({ salaryUnit: e.target.value })} {...fp('salaryUnit')}>
                        {UNITS.map((u) => (
                          <option key={u} value={u}>
                            / {vi.job.salaryUnits[u]}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </div>
                {warning && (
                  <div className="alert alert-warning small py-2 mb-0" role="status">
                    <i className="bi bi-exclamation-triangle me-1" aria-hidden="true" />
                    {warning}
                  </div>
                )}

                <Field id={`${baseId}-salaryNote`} label={t.salaryNote} error={errors.salaryNote}>
                  <input className="form-control" maxLength={200} placeholder={t.salaryNotePlaceholder} value={form.salaryNote} onChange={(e) => set({ salaryNote: e.target.value })} {...fp('salaryNote')} />
                </Field>

                <Field id={`${baseId}-workLocation`} label={t.location} required error={errors.workLocation}>
                  <input className={`form-control ${errors.workLocation ? 'is-invalid' : ''}`} maxLength={500} value={form.workLocation} onChange={(e) => set({ workLocation: e.target.value })} {...fp('workLocation')} />
                </Field>

                <Field id={`${baseId}-startDate`} label={t.startDate} required error={errors.startDate} hint={t.startDateHint}>
                  <input type="date" className={`form-control ${errors.startDate ? 'is-invalid' : ''}`} style={{ maxWidth: 220 }} min={d.limits.minStartDate} value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} {...fp('startDate')} />
                </Field>

                <Field id={`${baseId}-scheduleNote`} label={t.schedule} required error={errors.scheduleNote} hint={d.notes?.schedule}>
                  <textarea className={`form-control ${errors.scheduleNote ? 'is-invalid' : ''}`} rows={3} maxLength={1000} placeholder={t.schedulePlaceholder} value={form.scheduleNote} onChange={(e) => set({ scheduleNote: e.target.value })} {...fp('scheduleNote')} />
                </Field>
                {jobSlots.length > 0 && (
                  <details className="border rounded-3 p-2">
                    <summary className="small fw-semibold">{t.jobSchedule}</summary>
                    <div className="mt-2">
                      <WeekGrid mode="view" value={jobSlots} maxHour={24} label={t.jobSchedule} />
                    </div>
                  </details>
                )}

                <Field id={`${baseId}-content`} label={t.content} required error={errors.content}>
                  <textarea className={`form-control ${errors.content ? 'is-invalid' : ''}`} rows={6} maxLength={5000} placeholder={t.contentPlaceholder} value={form.content} onChange={(e) => set({ content: e.target.value })} {...fp('content')} />
                </Field>

                <Field id={`${baseId}-conditionsNote`} label={t.conditions} error={errors.conditionsNote}>
                  <textarea className="form-control" rows={3} maxLength={3000} placeholder={t.conditionsPlaceholder} value={form.conditionsNote} onChange={(e) => set({ conditionsNote: e.target.value })} {...fp('conditionsNote')} />
                </Field>
              </div>

              <aside className="col-lg-4">
                <div className="card offer-form-aside">
                  <div className="card-body d-grid gap-3">
                    <Field id={`${baseId}-expiresInDays`} label={t.expires} error={errors.expiresInDays} hint={t.expiresHint(formatDate(expiresDate))}>
                      <select className="form-select" value={form.expiresInDays} onChange={(e) => set({ expiresInDays: Number(e.target.value) })} {...fp('expiresInDays')}>
                        {Array.from({ length: d.limits.expiresInDaysMax - d.limits.expiresInDaysMin + 1 }, (_, i) => d.limits.expiresInDaysMin + i).map((n) => (
                          <option key={n} value={n}>
                            {t.expiresDays(n)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <button type="submit" className="btn btn-primary btn-lg w-100" disabled={busy}>
                      {busy ? <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" /> : <i className="bi bi-eye me-1" aria-hidden="true" />}
                      {t.preview}
                    </button>
                  </div>
                </div>
              </aside>
            </div>
          </fieldset>
        </form>
      ) : (
        <div className="row g-4">
          <div className="col-lg-8">
            <OfferLetter letter={preview.letter} preview audience="student" />
          </div>
          <aside className="col-lg-4">
            <div className="card offer-form-aside">
              <div className="card-body d-grid gap-2">
                {preview.warnings?.map((w) => (
                  <div key={w.code} className="alert alert-warning small py-2 mb-1" role="status">
                    <i className="bi bi-exclamation-triangle me-1" aria-hidden="true" />
                    {w.message}
                  </div>
                ))}
                <button type="button" className="btn btn-primary btn-lg" onClick={() => setConfirming(true)}>
                  <i className="bi bi-send me-1" aria-hidden="true" />
                  {revise ? t.sendRevise : t.send}
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => {
                    setStep('form');
                    scrollTop();
                  }}
                >
                  <i className="bi bi-pencil me-1" aria-hidden="true" />
                  {t.backToEdit}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      <ConfirmDialog
        show={confirming}
        title={t.confirmTitle(d.nextVersionNo)}
        description={d.notes?.confirmSend ?? t.confirmText}
        confirmLabel={revise ? t.sendRevise : t.send}
        onConfirm={send}
        onCancel={() => setConfirming(false)}
      />
      {unsavedDialog}
    </div>
  );
}
