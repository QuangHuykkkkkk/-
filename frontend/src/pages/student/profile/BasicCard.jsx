import { useEffect, useId, useRef, useState } from 'react';
import { uploadFile } from '../../../api/filesApi';
import { updateBasic } from '../../../api/studentApi';
import vi from '../../../i18n/vi';
import { formatDate, getInitials } from '../../../utils/format';
import { basicPayload } from '../../../utils/studentProfile';
import { validateOptionalEmail, validateText, validateVnPhone } from '../../../utils/validators';
import ProfileSection, { EditActions } from './ProfileSection';

const t = vi.studentProfile;
const f = t.fields;
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;

const validateUrl = (value) => {
  const text = String(value ?? '').trim();
  return text && !/^https?:\/\/[^\s.]+\.[^\s]{2,}$/i.test(text) ? vi.validation.urlInvalid : '';
};

const validate = (v) => ({
  fullName: validateText(v.fullName, { required: true, max: 100, requiredMessage: vi.validation.fullNameRequired }),
  phone: validateVnPhone(v.phone),
  contactEmail: validateOptionalEmail(v.contactEmail),
  onlineProfileUrl: validateUrl(v.onlineProfileUrl),
  dateOfBirth: v.dateOfBirth && (v.dateOfBirth >= new Date().toISOString().slice(0, 10) || v.dateOfBirth < '1950-01-01') ? vi.validation.dateInvalid : '',
});

/** Cắt vuông phần giữa ảnh và thu nhỏ còn 512px (canvas) */
const cropSquare = (file) =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const size = Math.min(512, side);
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      canvas
        .getContext('2d')
        .drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);
          resolve(blob ? new File([blob], 'avatar.jpg', { type: 'image/jpeg' }) : file);
        },
        'image/jpeg',
        0.9,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });

export function Avatar({ url, name, small = false }) {
  return url ? (
    <img src={url} alt="" className={`profile-avatar ${small ? 'profile-avatar-sm' : ''}`} />
  ) : (
    <span className={`profile-avatar ${small ? 'profile-avatar-sm' : ''}`} aria-hidden="true">
      {getInitials(name || '?')}
    </span>
  );
}

/**
 * Thẻ "Thông tin cơ bản".
 * @param {object} props  xem ProfilePage (data, editing, onEdit, onCancel, setDirty, save)
 */
export default function BasicCard({ data, editing, onEdit, onCancel, setDirty, save }) {
  const baseId = useId();
  const fileRef = useRef(null);
  const { profile } = data;
  const initial = () => ({
    fullName: profile.fullName ?? '',
    dateOfBirth: profile.dateOfBirth ?? '',
    phone: profile.phone ?? '',
    contactEmail: profile.contactEmail || profile.loginEmail || '',
    onlineProfileUrl: profile.onlineProfileUrl ?? '',
    avatar: profile.avatar ?? null,
  });
  const [values, setValues] = useState(initial);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [upload, setUpload] = useState({ pct: null, error: '' });

  // Mở chế độ sửa → lấy lại giá trị hiện tại
  useEffect(() => {
    if (!editing) return;
    setValues(initial());
    setTouched({});
    setSubmitted(false);
    setServerErrors({});
    setUpload({ pct: null, error: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const errors = validate(values);
  const errorOf = (field) => serverErrors[field] || (touched[field] || submitted ? errors[field] : '');

  const setField = (field) => (event) => {
    const value = event.target.value;
    setValues((v) => ({ ...v, [field]: value }));
    setServerErrors((e) => ({ ...e, [field]: undefined }));
    setDirty(true);
  };
  const touch = (field) => () => setTouched((x) => ({ ...x, [field]: true }));

  const pickAvatar = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) return setUpload({ pct: null, error: f.avatarInvalid });
    if (file.size > MAX_BYTES) return setUpload({ pct: null, error: vi.studentProfile.cv.tooLarge });
    setUpload({ pct: 0, error: '' });
    try {
      const square = await cropSquare(file);
      const uploaded = await uploadFile(square, 'avatar', (pct) => setUpload({ pct, error: '' }));
      setValues((v) => ({ ...v, avatar: { id: uploaded.id, url: uploaded.url } }));
      setDirty(true);
      setUpload({ pct: null, error: '' });
    } catch (err) {
      setUpload({ pct: null, error: err?.message || vi.student.saveFailed });
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    const first = Object.keys(errors).find((k) => errors[k]);
    if (first) {
      document.getElementById(`${baseId}-${first}`)?.focus();
      return;
    }
    setSaving(true);
    const result = await save(
      () =>
        updateBasic(
          basicPayload(profile, {
            fullName: values.fullName.trim(),
            dateOfBirth: values.dateOfBirth || null,
            phone: values.phone.trim(),
            contactEmail: values.contactEmail.trim(),
            onlineProfileUrl: values.onlineProfileUrl.trim(),
            avatarFileId: values.avatar?.id ?? null,
          }),
        ),
      'basic',
    );
    setSaving(false);
    if (result.fields) setServerErrors(result.fields);
  };

  const field = (name, label, props = {}, hint) => (
    <div className={props.col ?? 'col-md-6'}>
      <label htmlFor={`${baseId}-${name}`} className="form-label fw-medium">
        {label}
        {props.required && <span className="text-danger" aria-hidden="true"> *</span>}
      </label>
      <input
        id={`${baseId}-${name}`}
        className={`form-control ${errorOf(name) ? 'is-invalid' : ''}`}
        value={values[name]}
        onChange={setField(name)}
        onBlur={touch(name)}
        aria-invalid={errorOf(name) ? true : undefined}
        aria-describedby={[errorOf(name) ? `${baseId}-${name}-error` : null, hint ? `${baseId}-${name}-hint` : null].filter(Boolean).join(' ') || undefined}
        type={props.type ?? 'text'}
        inputMode={props.inputMode}
        maxLength={props.maxLength}
        autoComplete={props.autoComplete}
      />
      {errorOf(name) && (
        <div id={`${baseId}-${name}-error`} className="invalid-feedback">
          {errorOf(name)}
        </div>
      )}
      {hint && (
        <div id={`${baseId}-${name}-hint`} className="form-text">
          {hint}
        </div>
      )}
    </div>
  );

  return (
    <ProfileSection id="basic" title={t.sections.basic} editing={editing} onEdit={onEdit}>
      {!editing ? (
        <div className="d-flex flex-wrap gap-3 align-items-start">
          <Avatar url={profile.avatar?.url} name={profile.fullName} />
          <dl className="row mb-0 flex-grow-1 small">
            <dt className="col-sm-4 fw-normal text-body-secondary">{f.fullName}</dt>
            <dd className="col-sm-8 fw-semibold">{profile.fullName || vi.student.noneYet}</dd>
            <dt className="col-sm-4 fw-normal text-body-secondary">{t.view.dateOfBirth}</dt>
            <dd className="col-sm-8">{profile.dateOfBirth ? formatDate(profile.dateOfBirth) : '—'}</dd>
            <dt className="col-sm-4 fw-normal text-body-secondary">{t.view.phone}</dt>
            <dd className="col-sm-8">{profile.phone || '—'}</dd>
            <dt className="col-sm-4 fw-normal text-body-secondary">{t.view.contactEmail}</dt>
            <dd className="col-sm-8 text-break">{profile.contactEmail || profile.loginEmail}</dd>
            <dt className="col-sm-4 fw-normal text-body-secondary">{t.view.onlineProfile}</dt>
            <dd className="col-sm-8 text-break mb-0">
              {profile.onlineProfileUrl ? (
                <a href={profile.onlineProfileUrl} target="_blank" rel="noopener noreferrer">
                  {profile.onlineProfileUrl.replace(/^https?:\/\//, '')}
                </a>
              ) : (
                '—'
              )}
            </dd>
          </dl>
        </div>
      ) : (
        <form noValidate onSubmit={submit}>
          <div className="d-flex align-items-center gap-3 mb-3">
            <Avatar url={values.avatar?.url} name={values.fullName} />
            <div>
              <div className="fw-medium">{f.avatar}</div>
              <div className="d-flex flex-wrap gap-2 my-1">
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => fileRef.current?.click()} disabled={upload.pct !== null}>
                  <i className="bi bi-image me-1" aria-hidden="true" />
                  {values.avatar ? f.avatarChange : f.avatarUpload}
                </button>
                {values.avatar && (
                  <button
                    type="button"
                    className="btn btn-sm btn-link text-danger"
                    onClick={() => {
                      setValues((v) => ({ ...v, avatar: null }));
                      setDirty(true);
                    }}
                  >
                    {f.avatarRemove}
                  </button>
                )}
              </div>
              <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.webp" className="d-none" onChange={pickAvatar} aria-label={f.avatarUpload} />
              {upload.pct !== null && (
                <div className="small" role="status">
                  {f.avatarUploading(upload.pct)}
                </div>
              )}
              {upload.error && (
                <div className="small text-danger" role="alert">
                  {upload.error}
                </div>
              )}
              <div className="form-text mt-0">{f.avatarHint}</div>
            </div>
          </div>
          <div className="row g-3">
            {field('fullName', f.fullName, { required: true, maxLength: 100, autoComplete: 'name' })}
            {field('dateOfBirth', f.dateOfBirth, { type: 'date' })}
            {field('phone', f.phone, { type: 'tel', inputMode: 'numeric', maxLength: 10, autoComplete: 'tel' })}
            {field('contactEmail', f.contactEmail, { type: 'email', autoComplete: 'email' }, f.contactEmailHint)}
            {field('onlineProfileUrl', f.onlineProfileUrl, { type: 'url', col: 'col-12', maxLength: 500 }, f.onlineProfileHint)}
          </div>
          <EditActions saving={saving} onCancel={onCancel} disabled={upload.pct !== null} />
        </form>
      )}
    </ProfileSection>
  );
}
