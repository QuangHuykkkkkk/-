import { useEffect, useId, useRef, useState } from 'react';
import { updateBio } from '../../../api/studentApi';
import RichText from '../../../components/jobs/RichText';
import vi from '../../../i18n/vi';
import { insertAtCursor } from '../../../utils/studentProfile';
import ProfileSection, { EditActions } from './ProfileSection';

const t = vi.studentProfile;

/** Thẻ "Giới thiệu bản thân": tối đa 1.000 ký tự, bộ đếm, 3 câu gợi ý bấm để chèn */
export default function BioCard({ data, editing, onEdit, onCancel, setDirty, save }) {
  const baseId = useId();
  const ref = useRef(null);
  const max = data.config?.bioMax ?? 1000;
  const [bio, setBio] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    setBio(data.profile.bio ?? '');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const change = (value) => {
    setBio(value.slice(0, max));
    setError('');
    setDirty(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    const result = await save(() => updateBio({ bio: bio.trim(), version: data.profile.version }), 'bio');
    setSaving(false);
    if (result.fields?.bio) setError(result.fields.bio);
  };

  return (
    <ProfileSection id="bio" title={t.sections.bio} editing={editing} onEdit={onEdit}>
      {!editing ? (
        data.profile.bio ? <RichText text={data.profile.bio} /> : <p className="text-body-secondary mb-0">{t.view.noBio}</p>
      ) : (
        <form noValidate onSubmit={submit}>
          <label htmlFor={`${baseId}-bio`} className="form-label fw-medium">
            {t.fields.bio}
          </label>
          <textarea
            ref={ref}
            id={`${baseId}-bio`}
            className={`form-control ${error ? 'is-invalid' : ''}`}
            rows={5}
            value={bio}
            maxLength={max}
            placeholder={t.fields.bioPlaceholder}
            onChange={(e) => change(e.target.value)}
            aria-describedby={`${baseId}-count ${error ? `${baseId}-error` : ''}`}
          />
          {error && (
            <div id={`${baseId}-error`} className="invalid-feedback">
              {error}
            </div>
          )}
          <div id={`${baseId}-count`} className="form-text text-end" aria-live="polite">
            {bio.length}/{max}
          </div>
          <div className="small text-body-secondary mb-1">{t.fields.bioSuggestionsLabel}</div>
          <div className="d-flex flex-wrap gap-2">
            {t.fields.bioSuggestions.map((s) => (
              <button key={s} type="button" className="btn btn-sm btn-outline-secondary text-start" onClick={() => change(insertAtCursor(ref.current, bio, s, max))}>
                <i className="bi bi-plus me-1" aria-hidden="true" />
                {s}
              </button>
            ))}
          </div>
          <EditActions saving={saving} onCancel={onCancel} />
        </form>
      )}
    </ProfileSection>
  );
}
