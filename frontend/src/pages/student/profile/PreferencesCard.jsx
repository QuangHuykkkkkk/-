import { useEffect, useId, useState } from 'react';
import { updatePreferences } from '../../../api/studentApi';
import AreaSelect from '../../../components/catalog/AreaSelect';
import { useCatalog } from '../../../components/catalog/catalogCache';
import IndustrySelect from '../../../components/catalog/IndustrySelect';
import vi from '../../../i18n/vi';
import ProfileSection, { EditActions } from './ProfileSection';

const t = vi.studentProfile;
const p = t.preferences;

function Chips({ items, label, onRemove, emptyText }) {
  if (!items.length) return <p className="small text-body-secondary mb-0">{emptyText}</p>;
  return (
    <ul className="list-unstyled d-flex flex-wrap gap-2 mb-0">
      {items.map((item) => (
        <li key={item.id} className="badge rounded-pill badge-soft badge-soft-info badge-md">
          {label(item)}
          {onRemove && (
            <button type="button" className="btn btn-sm btn-link p-0 ms-1 text-reset" onClick={() => onRemove(item)} aria-label={vi.student.remove(label(item))}>
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

const areaLabel = (a) => [a.name, a.provinceName].filter(Boolean).join(', ');

/** Thẻ "Khu vực và ngành mong muốn": chọn nhiều quận/huyện (tối đa 5) và ngành (tối đa 5), hiện thành chip */
export default function PreferencesCard({ data, editing, onEdit, onCancel, setDirty, save }) {
  const baseId = useId();
  const maxAreas = data.config?.maxPreferredLocations ?? 5;
  const maxIndustries = data.config?.maxPreferredIndustries ?? 5;
  const provinces = useCatalog('locations');
  const [areas, setAreas] = useState([]);
  const [industries, setIndustries] = useState([]);
  const [area, setArea] = useState({ province: null, district: null });
  const [industry, setIndustry] = useState(null);
  const [industryItem, setIndustryItem] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const districts = useCatalog('locations', { parentId: area.province ?? '' }, Boolean(area.province));

  useEffect(() => {
    if (!editing) return;
    setAreas(data.preferredLocations);
    setIndustries(data.preferredIndustries);
    setArea({ province: null, district: null });
    setIndustry(null);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const addArea = () => {
    if (!area.district || areas.some((a) => a.id === area.district)) return;
    const d = districts.items.find((x) => x.id === area.district);
    const prov = provinces.items.find((x) => x.id === area.province);
    setAreas((list) => [...list, { id: area.district, name: d?.name ?? `#${area.district}`, provinceId: area.province, provinceName: prov?.name }]);
    setArea({ province: area.province, district: null });
    setDirty(true);
  };

  const addIndustry = () => {
    if (!industry || industries.some((x) => x.id === industry)) return;
    setIndustries((list) => [...list, { id: industry, name: industryItem?.name ?? `#${industry}` }]);
    setIndustry(null);
    setDirty(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    const result = await save(() => updatePreferences({ locationIds: areas.map((a) => a.id), industryIds: industries.map((x) => x.id) }), 'preferences');
    setSaving(false);
    if (result.fields) setErrors(result.fields);
  };

  return (
    <ProfileSection id="preferences" title={t.sections.preferences} editing={editing} onEdit={onEdit}>
      {!editing ? (
        <div className="d-grid gap-3">
          <div>
            <div className="small fw-semibold text-body-secondary mb-1">{p.areas}</div>
            <Chips items={data.preferredLocations} label={areaLabel} emptyText={p.noAreas} />
          </div>
          <div>
            <div className="small fw-semibold text-body-secondary mb-1">{p.industries}</div>
            <Chips items={data.preferredIndustries} label={(x) => x.name} emptyText={p.noIndustries} />
          </div>
        </div>
      ) : (
        <form noValidate onSubmit={submit}>
          <fieldset className="mb-4">
            <legend className="fs-6 fw-semibold mb-1">{p.areas}</legend>
            <p className="small text-body-secondary mb-2">{p.areasHint(maxAreas)}</p>
            <div className="d-flex flex-wrap align-items-end gap-2 mb-2">
              <div className="flex-grow-1" style={{ minWidth: 240 }}>
                <AreaSelect province={area.province} district={area.district} onChange={setArea} />
              </div>
              <button type="button" className="btn btn-outline-primary" onClick={addArea} disabled={!area.district || areas.length >= maxAreas}>
                {p.addArea}
              </button>
            </div>
            {areas.length >= maxAreas && <div className="small text-body-secondary mb-2">{p.maxReached(maxAreas)}</div>}
            <Chips
              items={areas}
              label={areaLabel}
              emptyText={p.noAreas}
              onRemove={(a) => {
                setAreas((list) => list.filter((x) => x.id !== a.id));
                setDirty(true);
              }}
            />
            {errors.locationIds && <div className="text-danger small mt-1">{errors.locationIds}</div>}
          </fieldset>

          <fieldset>
            <legend className="fs-6 fw-semibold mb-1">{p.industries}</legend>
            <p className="small text-body-secondary mb-2">{p.industriesHint(maxIndustries)}</p>
            <div className="d-flex flex-wrap align-items-end gap-2 mb-2">
              <div className="flex-grow-1" style={{ minWidth: 240 }}>
                <IndustrySelect
                  id={`${baseId}-industry`}
                  label={vi.jobs.fields.industry}
                  value={industry}
                  onChange={(id, item) => {
                    setIndustry(id);
                    setIndustryItem(item ?? null);
                  }}
                />
              </div>
              <button type="button" className="btn btn-outline-primary" onClick={addIndustry} disabled={!industry || industries.length >= maxIndustries}>
                {p.addIndustry}
              </button>
            </div>
            <Chips
              items={industries}
              label={(x) => x.name}
              emptyText={p.noIndustries}
              onRemove={(x) => {
                setIndustries((list) => list.filter((y) => y.id !== x.id));
                setDirty(true);
              }}
            />
            {errors.industryIds && <div className="text-danger small mt-1">{errors.industryIds}</div>}
          </fieldset>
          <EditActions saving={saving} onCancel={onCancel} />
        </form>
      )}
    </ProfileSection>
  );
}
