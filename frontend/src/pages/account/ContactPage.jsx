import { useEffect, useRef, useState } from 'react';
import { getContact, updateContact } from '../../api/accountApi';
import LoadError from '../../components/common/LoadError';
import PageHeader from '../../components/common/PageHeader';
import SkeletonBlocks from '../../components/common/SkeletonBlocks';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useToast from '../../hooks/useToast';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import vi from '../../i18n/vi';
import { getFieldErrors, isVersionConflict } from '../../utils/apiErrors';
import TextField from '../auth/TextField';

const t = vi.account.contact;

/** Thông tin liên hệ: SV dùng chung với hồ sơ cá nhân, NTD dùng chung với hồ sơ đơn vị */
export default function ContactPage() {
  const title = vi.account.items.contact.label;
  useDocumentTitle(title);
  const { user } = useAuth();
  const toast = useToast();
  const { data, error, reload, setData } = useFetch(getContact, []);
  const [values, setValues] = useState({ contactEmail: '', phone: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    if (data) setValues({ contactEmail: data.contactEmail, phone: data.phone });
  }, [data]);

  const changed = Boolean(data) && (values.contactEmail !== data.contactEmail || values.phone !== data.phone);
  const unsavedDialog = useUnsavedChanges(changed && !busy);
  const set = (key) => (e) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    setErrors((x) => ({ ...x, [key]: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busyRef.current || !changed) return;
    busyRef.current = true;
    setBusy(true);
    setErrors({});
    try {
      setData(await updateContact({ ...values, version: data.version }));
      toast.success(vi.account.saved);
    } catch (err) {
      if (isVersionConflict(err)) {
        toast.error(vi.account.versionConflict);
        reload();
      } else {
        const fields = getFieldErrors(err);
        setErrors(fields);
        if (!Object.keys(fields).length) toast.error(err?.message || vi.errors.generic);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  let body;
  if (error && !data) body = <LoadError message={vi.account.loadError} onRetry={reload} />;
  else if (!data) body = <SkeletonBlocks heights={[260]} />;
  else {
    body = (
      <div className="card" style={{ maxWidth: 640 }}>
        <div className="card-body">
          <form onSubmit={submit} noValidate>
            <TextField
              label={t.email}
              type="email"
              autoComplete="email"
              value={values.contactEmail}
              onChange={set('contactEmail')}
              error={errors.contactEmail}
              hint={user.role === 'student' ? t.studentEmailHint : undefined}
              maxLength={191}
              disabled={busy}
            />
            <TextField
              label={t.phone}
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              value={values.phone}
              onChange={set('phone')}
              error={errors.phone}
              maxLength={15}
              disabled={busy}
            />
            <p className="small text-body-secondary">
              <i className="bi bi-info-circle me-1" aria-hidden="true" />
              {data.note}
            </p>
            <button type="submit" className="btn btn-primary" disabled={busy || !changed}>
              {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
              {vi.account.saveChanges}
            </button>
          </form>
        </div>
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
