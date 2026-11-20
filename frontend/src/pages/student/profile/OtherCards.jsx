import { useState } from 'react';
import { Link } from 'react-router-dom';
import { updatePrivacy } from '../../../api/studentApi';
import WeekGrid from '../../../components/common/WeekGrid';
import PrivacyOptions from '../../../components/student/PrivacyOptions';
import vi from '../../../i18n/vi';
import { fromApiSlots, summaryText } from '../../../utils/availability';
import ProfileSection from './ProfileSection';

const t = vi.studentProfile;

/** Thẻ "Lịch rảnh" (tóm tắt): WeekGrid xem + tổng giờ/tuần + nút tới trang chỉnh lịch */
export function AvailabilityCard({ data }) {
  const slots = fromApiSlots(data.availability?.slots ?? []);
  return (
    <ProfileSection
      id="availability"
      title={t.sections.availability}
      actions={
        <Link to="/sinh-vien/lich-ranh" className="btn btn-sm btn-outline-primary">
          <i className="bi bi-calendar-week me-1" aria-hidden="true" />
          {t.availability.edit}
        </Link>
      }
    >
      {slots.length ? (
        <>
          <p className="fw-semibold mb-2">{summaryText(slots)}</p>
          <WeekGrid mode="view" value={slots} maxHour={24} label={t.sections.availability} />
        </>
      ) : (
        <p className="text-body-secondary mb-0">{t.availability.empty}</p>
      )}
    </ProfileSection>
  );
}

/** Thẻ "Quyền riêng tư liên hệ": đổi là lưu ngay */
export function PrivacyCard({ data, save }) {
  const [saving, setSaving] = useState(false);
  const change = async (value) => {
    if (value === data.profile.contactSharePolicy) return;
    setSaving(true);
    await save(() => updatePrivacy(value), 'privacy', { message: t.privacy.updated, keepEditing: true });
    setSaving(false);
  };
  return (
    <ProfileSection id="privacy" title={t.sections.privacy}>
      <PrivacyOptions value={data.profile.contactSharePolicy} onChange={change} disabled={saving} />
    </ProfileSection>
  );
}
