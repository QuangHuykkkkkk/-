import { useEffect, useId, useState } from 'react';
import { updateEducation } from '../../../api/studentApi';
import SchoolInput from '../../../components/student/SchoolInput';
import vi from '../../../i18n/vi';
import ProfileSection, { EditActions } from './ProfileSection';

const t = vi.studentProfile;

/** Thẻ "Học vấn": trường (gợi ý danh sách trường) + chuyên ngành */
export default function EducationCard({ data, editing, onEdit, onCancel, setDirty, save }) {
  const baseId = useId();
  const { profile } = data;
  const [values, setValues] = useState({ schoolName: '', major: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    setValues({ schoolName: profile.schoolName ?? '', major: profile.major ?? '' });
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const set = (field) => (value) => {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
    setDirty(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    const result = await save(
      () => updateEducation({ schoolName: values.schoolName.trim(), major: values.major.trim(), version: profile.version }),
      'education',
    );
    setSaving(false);
    if (result.fields) setErrors(result.fields);
  };

  return (
    <ProfileSection id="education" title={t.sections.education} editing={editing} onEdit={onEdit}>
      {!editing ? (
        <dl className="row mb-0 small">
          <dt className="col-sm-4 fw-normal text-body-secondary">{t.view.school}</dt>
          <dd className="col-sm-8 fw-semibold">{profile.schoolName || vi.student.noneYet}</dd>
          <dt className="col-sm-4 fw-normal text-body-secondary">{t.view.major}</dt>
          <dd className="col-sm-8 mb-0">{profile.major || '—'}</dd>
        </dl>
      ) : (
        <form noValidate onSubmit={submit}>
          <div className="row g-3">
            <div className="col-md-7">
              <SchoolInput id={`${baseId}-school`} label={t.fields.schoolName} value={values.schoolName} onChange={set('schoolName')} error={errors.schoolName} />
            </div>
            <div className="col-md-5">
              <label htmlFor={`${baseId}-major`} className="form-label fw-medium">
                {t.fields.major}
              </label>
              <input
                id={`${baseId}-major`}
                className={`form-control ${errors.major ? 'is-invalid' : ''}`}
                value={values.major}
                maxLength={150}
                onChange={(e) => set('major')(e.target.value)}
              />
              {errors.major && <div className="invalid-feedback">{errors.major}</div>}
            </div>
          </div>
          <EditActions saving={saving} onCancel={onCancel} />
        </form>
      )}
    </ProfileSection>
  );
}
