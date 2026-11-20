import { useEffect, useState } from 'react';
import { replaceSkills } from '../../../api/studentApi';
import SkillPicker from '../../../components/catalog/SkillPicker';
import vi from '../../../i18n/vi';
import ProfileSection, { EditActions } from './ProfileSection';

const t = vi.studentProfile;
const LEVELS = [1, 2, 3, 4, 5];

/** 5 chấm tự đánh giá (bấm lại đúng mức đang chọn để bỏ) */
function LevelDots({ name, level, onChange }) {
  return (
    <div className="skill-dots" role="group" aria-label={`${t.fields.skillLevel}: ${name}`}>
      {LEVELS.map((n) => (
        <button
          key={n}
          type="button"
          className={`skill-dot ${level && n <= level ? 'is-on' : ''}`}
          aria-label={t.fields.skillLevelSet(name, n)}
          aria-pressed={level === n}
          onClick={() => onChange(level === n ? null : n)}
        />
      ))}
    </div>
  );
}

function StaticDots({ name, level }) {
  if (!level) return null;
  return (
    <span className="d-inline-flex gap-1 ms-2 align-middle" role="img" aria-label={t.fields.skillLevelOf(name, level)}>
      {LEVELS.map((n) => (
        <span key={n} className={`skill-dot-static ${n <= level ? 'is-on' : ''}`} />
      ))}
    </span>
  );
}

/** Thẻ "Kỹ năng": SkillPicker (không có bắt buộc/ưu tiên), tối đa 20, mức tự đánh giá 1–5 tuỳ chọn */
export default function SkillsCard({ data, editing, onEdit, onCancel, setDirty, save }) {
  const max = data.config?.maxSkills ?? 20;
  const [skills, setSkills] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    setSkills(data.skills.map((s) => ({ id: s.skillId, name: s.name, level: s.level })));
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const pick = (list) => {
    setSkills((current) => list.map((s) => ({ id: s.id, name: s.name, level: current.find((c) => c.id === s.id)?.level ?? null })));
    setDirty(true);
  };

  const setLevel = (id, level) => {
    setSkills((current) => current.map((s) => (s.id === id ? { ...s, level } : s)));
    setDirty(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    const result = await save(() => replaceSkills(skills.map((s) => ({ skillId: s.id, level: s.level }))), 'skills');
    setSaving(false);
    if (result.fields?.skills) setError(result.fields.skills);
  };

  return (
    <ProfileSection id="skills" title={t.sections.skills} editing={editing} onEdit={onEdit}>
      {!editing ? (
        data.skills.length ? (
          <ul className="list-unstyled d-flex flex-wrap gap-2 mb-0">
            {data.skills.map((s) => (
              <li key={s.skillId} className="badge rounded-pill badge-soft badge-soft-info badge-md">
                {s.name}
                <StaticDots name={s.name} level={s.level} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-secondary mb-0">{t.view.noSkills}</p>
        )
      ) : (
        <form noValidate onSubmit={submit}>
          <SkillPicker value={skills.map((s) => ({ id: s.id, name: s.name, isRequired: true }))} onChange={pick} max={max} label={t.fields.skills} error={error} />
          {skills.length > 0 && (
            <ul className="list-group mt-3">
              {skills.map((s) => (
                <li key={s.id} className="list-group-item d-flex flex-wrap align-items-center gap-2">
                  <span className="me-auto">{s.name}</span>
                  <span className="small text-body-secondary">{s.level ? `${s.level}/5` : t.fields.skillLevelNone}</span>
                  <LevelDots name={s.name} level={s.level} onChange={(level) => setLevel(s.id, level)} />
                </li>
              ))}
            </ul>
          )}
          <EditActions saving={saving} onCancel={onCancel} />
        </form>
      )}
    </ProfileSection>
  );
}
