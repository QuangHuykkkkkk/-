import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getPrivacy, savePrivacy } from '../../api/accountApi';
import LoadError from '../../components/common/LoadError';
import PageHeader from '../../components/common/PageHeader';
import SkeletonBlocks from '../../components/common/SkeletonBlocks';
import PrivacyOptions from '../../components/student/PrivacyOptions';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useToast from '../../hooks/useToast';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import vi from '../../i18n/vi';
import '../student/Student.css';

const t = vi.account.privacy;

/** Quyền riêng tư của sinh viên: /sinh-vien/tai-khoan/rieng-tu */
export default function PrivacyPage() {
  const title = vi.account.items.privacy.label;
  useDocumentTitle(title);
  const id = useId();
  const toast = useToast();
  const { data, error, reload, setData } = useFetch(getPrivacy, []);
  const [values, setValues] = useState(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    if (data) setValues({ contactSharePolicy: data.contactSharePolicy, isDiscoverable: data.isDiscoverable });
  }, [data]);

  const changes = values && data ? Object.fromEntries(Object.entries(values).filter(([key, value]) => data[key] !== value)) : {};
  const changed = Object.keys(changes).length > 0;
  const unsavedDialog = useUnsavedChanges(changed && !busy);
  const restricting = data?.contactSharePolicy === 'on_apply' && values?.contactSharePolicy === 'on_interview';

  const save = async () => {
    if (busyRef.current || !changed) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const { contactSharePolicy, isDiscoverable, changeNotice } = await savePrivacy(changes);
      setData({ contactSharePolicy, isDiscoverable, changeNotice });
      toast.success(vi.account.saved);
    } catch (err) {
      toast.error(err?.message || vi.errors.generic);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  let body;
  if (error && !data) body = <LoadError message={vi.account.loadError} onRetry={reload} />;
  else if (!data || !values) body = <SkeletonBlocks heights={[260, 120]} />;
  else {
    body = (
      <div className="d-grid gap-3">
        <section className="card" aria-labelledby={`${id}-contact`}>
          <div className="card-body">
            <h2 id={`${id}-contact`} className="h5 fw-bold">
              {t.contactTitle}
            </h2>
            <PrivacyOptions
              value={values.contactSharePolicy}
              onChange={(contactSharePolicy) => setValues((v) => ({ ...v, contactSharePolicy }))}
              disabled={busy}
            />
            <div aria-live="polite">
              {restricting && (
                <div className="alert alert-warning mt-3 mb-0">
                  <i className="bi bi-exclamation-triangle me-2" aria-hidden="true" />
                  {data.changeNotice}
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="card" aria-labelledby={`${id}-score`}>
          <div className="card-body">
            <h2 id={`${id}-score`} className="h5 fw-bold">
              {t.scoreTitle}
            </h2>
            <div className="form-check form-switch">
              <input
                id={`${id}-discoverable`}
                className="form-check-input"
                type="checkbox"
                role="switch"
                checked={values.isDiscoverable}
                onChange={(e) => setValues((v) => ({ ...v, isDiscoverable: e.target.checked }))}
                disabled={busy}
                aria-describedby={values.isDiscoverable ? undefined : `${id}-off`}
              />
              <label className="form-check-label" htmlFor={`${id}-discoverable`}>
                {t.discoverable}
              </label>
            </div>
            <div aria-live="polite">
              {!values.isDiscoverable && (
                <p id={`${id}-off`} className="small text-body-secondary mt-2 mb-0">
                  {t.discoverableOff}
                </p>
              )}
            </div>
          </div>
        </section>

        <div>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy || !changed}>
            {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
            {vi.account.saveChanges}
          </button>
        </div>

        <section className="card" aria-labelledby={`${id}-views`}>
          <div className="card-body">
            <h2 id={`${id}-views`} className="h5 fw-bold">
              {t.viewsLink}
            </h2>
            <p className="text-body-secondary mb-2">{t.viewsText}</p>
            <Link to="/sinh-vien/tai-khoan/luot-xem-ho-so">
              {t.viewsLink}
              <i className="bi bi-arrow-right ms-1" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <>
      <PageHeader title={title} />
      {body}
      {unsavedDialog}
    </>
  );
}
