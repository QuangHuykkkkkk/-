import { useEffect, useId, useMemo, useState } from 'react';
import { getNotificationPreferences, saveNotificationPreferences } from '../api/notificationsApi';
import PageHeader from '../components/common/PageHeader';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useToast from '../hooks/useToast';
import useTooltip from '../hooks/useTooltip';
import useUnsavedChanges from '../hooks/useUnsavedChanges';
import vi from '../i18n/vi';

const t = vi.notificationSettings;

/** Công tắc email; loại bắt buộc → khoá + tooltip (bọc span để tooltip hiện cả khi input bị disabled) */
function EmailSwitch({ pref, checked, onChange }) {
  const id = useId();
  const tipRef = useTooltip(pref.lockedReason ?? t.locked, { enabled: pref.emailLocked });
  const input = (
    <div className="form-check form-switch mb-0 d-inline-block">
      <input
        id={id}
        className="form-check-input"
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={pref.emailLocked}
        onChange={(e) => onChange(e.target.checked)}
        aria-describedby={pref.emailLocked ? `${id}-lock` : undefined}
      />
      <label className="visually-hidden" htmlFor={id}>
        {t.emailFor(pref.label)}
      </label>
    </div>
  );
  if (!pref.emailLocked) return input;
  return (
    <span ref={tipRef} tabIndex={0} className="d-inline-flex align-items-center gap-1" aria-label={pref.lockedReason ?? t.locked}>
      {input}
      <i className="bi bi-lock-fill text-body-secondary small" aria-hidden="true" />
      <span id={`${id}-lock`} className="visually-hidden">
        {pref.lockedReason ?? t.locked}
      </span>
    </span>
  );
}

/** Cài đặt thông báo: /sinh-vien/tai-khoan/thong-bao và /ntd/cai-dat/thong-bao (bảng theo vai trò do API trả) */
export default function NotificationSettingsPage() {
  useDocumentTitle(t.title);
  const toast = useToast();
  const [prefs, setPrefs] = useState({ data: null, error: null });
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getNotificationPreferences()
      .then((data) => {
        if (!alive) return;
        setPrefs({ data, error: null });
        setValues(Object.fromEntries(data.map((p) => [p.type, p.emailEnabled])));
      })
      .catch((error) => alive && setPrefs({ data: null, error }));
    return () => {
      alive = false;
    };
  }, []);

  const changed = useMemo(() => (prefs.data ?? []).filter((p) => !p.emailLocked && values[p.type] !== p.emailEnabled), [prefs.data, values]);
  const unsavedDialog = useUnsavedChanges(changed.length > 0);

  const groups = useMemo(() => {
    const map = new Map();
    (prefs.data ?? []).forEach((p) => {
      if (!map.has(p.group)) map.set(p.group, { label: p.groupLabel, items: [] });
      map.get(p.group).items.push(p);
    });
    return [...map.entries()];
  }, [prefs.data]);

  const save = async () => {
    if (busy || !changed.length) return;
    setBusy(true);
    try {
      const data = await saveNotificationPreferences(changed.map((p) => ({ type: p.type, emailEnabled: values[p.type] })));
      setPrefs({ data, error: null });
      setValues(Object.fromEntries(data.map((p) => [p.type, p.emailEnabled])));
      toast.success(t.saved);
    } catch (err) {
      toast.error(err?.message || vi.errors.generic);
    } finally {
      setBusy(false);
    }
  };

  let body;
  if (prefs.error) {
    body = <div className="alert alert-danger">{t.loadError}</div>;
  } else if (!prefs.data) {
    body = (
      <div className="placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        <span className="placeholder w-100 rounded d-block" style={{ height: 320 }} />
      </div>
    );
  } else {
    body = (
      <div className="card">
        <div className="table-responsive">
          <table className="table align-middle mb-0 notification-settings">
            <thead>
              <tr>
                <th scope="col">{t.type}</th>
                <th scope="col" className="text-center" style={{ width: '9rem' }}>
                  {t.inApp}
                </th>
                <th scope="col" className="text-center" style={{ width: '7rem' }}>
                  {t.email}
                </th>
              </tr>
            </thead>
            {groups.map(([key, g]) => (
              <tbody key={key}>
                <tr className="table-light">
                  <th scope="rowgroup" colSpan={3} className="small text-uppercase text-body-secondary">
                    {g.label}
                  </th>
                </tr>
                {g.items.map((p) => (
                  <tr key={p.type}>
                    <th scope="row" className="fw-normal">
                      {p.label}
                      {p.emailMode === 'digest' && (
                        <span className="badge rounded-pill badge-soft badge-soft-info ms-2" title={t.digestHint}>
                          {t.digest}
                        </span>
                      )}
                    </th>
                    <td className="text-center">
                      <i className="bi bi-check-circle-fill text-body-tertiary" aria-hidden="true" title={t.inAppOn} />
                      <span className="visually-hidden">{t.inAppOn}</span>
                    </td>
                    <td className="text-center">
                      <EmailSwitch pref={p} checked={Boolean(values[p.type])} onChange={(v) => setValues((s) => ({ ...s, [p.type]: v }))} />
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto" style={{ maxWidth: 52 * 16 }}>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      {body}
      {prefs.data && (
        <div className="d-flex flex-wrap align-items-center justify-content-end gap-2 mt-3">
          <span className="small text-body-secondary me-auto" aria-live="polite">
            {changed.length ? t.unsavedHint : t.noChanges}
          </span>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy || !changed.length}>
            {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
            {t.save}
          </button>
        </div>
      )}
      {unsavedDialog}
    </div>
  );
}
