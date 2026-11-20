import { useEffect, useState } from 'react';
import { getAvailability, replaceAvailability } from '../../api/studentApi';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import PageHeader from '../../components/common/PageHeader';
import WeekGrid from '../../components/common/WeekGrid';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useStudent from '../../hooks/useStudent';
import useToast from '../../hooks/useToast';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import vi from '../../i18n/vi';
import {
  dayShortName,
  fromApiSlots,
  gridMinHour,
  overnightPairs,
  sameSlots,
  shortSlots,
  STUDENT_PRESETS,
  summaryText,
  toApiSlots,
} from '../../utils/availability';
import { formatDateTime, timeAgo } from '../../utils/format';
import './Student.css';

const t = vi.availabilityPage;

/** Lịch rảnh trong tuần: /sinh-vien/lich-ranh */
export default function AvailabilityPage() {
  useDocumentTitle(t.title);
  const toast = useToast();
  const { refreshOverview } = useStudent();
  const query = useFetch(getAvailability, []);
  const [slots, setSlots] = useState(null);
  const [saved, setSaved] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!query.data) return;
    const loaded = fromApiSlots(query.data.slots);
    setSlots(loaded);
    setSaved(loaded);
  }, [query.data]);

  const dirty = slots !== null && saved !== null && !sameSlots(slots, saved);
  const leaveDialog = useUnsavedChanges(dirty);

  const save = async () => {
    setSaving(true);
    try {
      const data = await replaceAvailability(toApiSlots(slots));
      const next = fromApiSlots(data.slots);
      setSlots(next);
      setSaved(next);
      query.setData(data);
      toast.success(t.saved);
      refreshOverview();
    } catch (err) {
      if (err?.code === 'OVERLAP') {
        setSlots((current) => fromApiSlots(toApiSlots(current)));
        toast.error(t.overlapError);
      } else {
        toast.error(err?.message || vi.student.saveFailed);
      }
    } finally {
      setSaving(false);
    }
  };

  const header = <PageHeader title={t.title} subtitle={t.subtitle} />;

  if (query.error && !query.data) {
    return (
      <>
        {header}
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <span className="me-auto">{vi.student.loadError}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={query.reload}>
            {vi.common.retry}
          </button>
        </div>
      </>
    );
  }

  if (!slots) {
    return (
      <>
        {header}
        <div className="card placeholder-glow" aria-busy="true">
          <div className="card-body">
            <span className="visually-hidden">{vi.common.loading}</span>
            <span className="placeholder col-6 d-block mb-3" />
            <span className="placeholder w-100 d-block rounded" style={{ height: 320 }} />
          </div>
        </div>
      </>
    );
  }

  const overnight = overnightPairs(slots);
  const short = shortSlots(slots);

  return (
    <div className="student-sticky-bar-page">
      {header}

      {query.data?.isStale && (
        <div className="alert alert-info d-flex gap-2" role="status">
          <i className="bi bi-calendar2-week" aria-hidden="true" />
          <span>{t.stale}</span>
        </div>
      )}

      <div className="card">
        <div className="card-body">
          {query.data?.updatedAt && (
            <p className="small text-body-secondary mb-3" title={formatDateTime(query.data.updatedAt)}>
              {t.lastUpdated(timeAgo(query.data.updatedAt))}
            </p>
          )}
          {!slots.length && <p className="text-body-secondary small">{t.emptyHint}</p>}
          <WeekGrid
            mode="edit"
            value={slots}
            onChange={setSlots}
            minHour={gridMinHour(slots)}
            maxHour={24}
            step={30}
            allowOvernight
            addInSheet
            presets={STUDENT_PRESETS}
            onClearRequest={() => setConfirmClear(true)}
            onMerged={(n) => toast.info(t.merged(n))}
            label={t.title}
          />

          {overnight.length > 0 && (
            <div className="mt-3">
              <h2 className="h6 fw-bold">{t.overnightTitle}</h2>
              <ul className="list-unstyled d-flex flex-wrap gap-2 mb-0">
                {overnight.map((p) => (
                  <li key={`${p.day}-${p.start}`} className="badge rounded-pill badge-soft badge-soft-progress badge-md">
                    <i className="bi bi-moon-stars" aria-hidden="true" />
                    {dayShortName(p.day)} {p.start} → {dayShortName(p.nextDay)} {p.end} · {t.overnight}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {short.length > 0 && (
            <div className="alert alert-warning small mt-3 mb-0" role="status">
              <i className="bi bi-exclamation-triangle me-1" aria-hidden="true" />
              {t.shortSlots(short.map((s) => `${dayShortName(s.dayOfWeek)} ${s.start}–${s.end}`).join(', '))}
            </div>
          )}
        </div>
      </div>

      <div className="student-sticky-bar" role="region" aria-label={t.title}>
        <div className="app-container d-flex flex-wrap align-items-center gap-2">
          <span className="fw-semibold me-sm-auto w-100 w-sm-auto availability-total" aria-live="polite">
            <i className="bi bi-clock me-1" aria-hidden="true" />
            {summaryText(slots)}
          </span>
          <button type="button" className="btn btn-outline-secondary flex-fill flex-sm-grow-0" onClick={() => setSlots(saved)} disabled={!dirty || saving}>
            {t.discard}
          </button>
          <button type="button" className="btn btn-primary flex-fill flex-sm-grow-0" onClick={save} disabled={!dirty || saving}>
            {saving && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
            {t.save}
          </button>
        </div>
      </div>

      <ConfirmDialog
        show={confirmClear}
        tone="danger"
        title={t.clearTitle}
        description={t.clearText}
        confirmLabel={t.clearConfirm}
        onConfirm={() => {
          setSlots([]);
          setConfirmClear(false);
        }}
        onCancel={() => setConfirmClear(false)}
      />
      {leaveDialog}
    </div>
  );
}
