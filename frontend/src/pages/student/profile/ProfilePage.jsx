import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getStudentProfile } from '../../../api/studentApi';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import PageHeader from '../../../components/common/PageHeader';
import QuickProfileModal from '../../../components/student/QuickProfileModal';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import useMediaQuery from '../../../hooks/useMediaQuery';
import useStudent from '../../../hooks/useStudent';
import useToast from '../../../hooks/useToast';
import useUnsavedChanges from '../../../hooks/useUnsavedChanges';
import vi from '../../../i18n/vi';
import { getFieldErrors, isVersionConflict } from '../../../utils/apiErrors';
import { ScrollSpy } from '../../../utils/bootstrap';
import BasicCard from './BasicCard';
import BioCard from './BioCard';
import CompletenessCard from './CompletenessCard';
import CvsCard from './CvsCard';
import EducationCard from './EducationCard';
import ExperiencesCard from './ExperiencesCard';
import { AvailabilityCard, PrivacyCard } from './OtherCards';
import PreferencesCard from './PreferencesCard';
import SkillsCard from './SkillsCard';
import '../Student.css';

const t = vi.studentProfile;
const SECTIONS = ['basic', 'education', 'bio', 'skills', 'experiences', 'cvs', 'preferences', 'availability', 'privacy'];
/** Thẻ có chế độ sửa (thẻ còn lại thao tác lưu ngay) */
const EDITABLE = ['basic', 'education', 'bio', 'skills', 'experiences', 'preferences'];

const scrollToSection = (section) => {
  const el = document.getElementById(`profile-${section}`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById(`profile-${section}-title`)?.focus({ preventScroll: true });
};

function ProfileSkeleton() {
  return (
    <div className="row g-4 placeholder-glow" aria-busy="true">
      <span className="visually-hidden">{vi.common.loading}</span>
      <div className="col-lg-3 d-none d-lg-block">
        <span className="placeholder w-100 rounded d-block mb-3" style={{ height: 140 }} />
        <span className="placeholder w-100 rounded d-block" style={{ height: 280 }} />
      </div>
      <div className="col-lg-9">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card mb-3">
            <div className="card-body">
              <span className="placeholder col-4 d-block mb-3" />
              <span className="placeholder col-12 d-block mb-2" />
              <span className="placeholder col-8 d-block" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Hồ sơ sinh viên: /sinh-vien/ho-so */
export default function ProfilePage() {
  useDocumentTitle(t.title);
  const toast = useToast();
  const { refreshOverview } = useStudent();
  const isDesktop = useMediaQuery('(min-width: 992px)');
  const query = useFetch(getStudentProfile, []);
  const data = query.data;
  const [editing, setEditing] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [pendingSection, setPendingSection] = useState(null);
  const [conflict, setConflict] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const leaveDialog = useUnsavedChanges(Boolean(editing) && dirty);

  /** Mỗi lúc chỉ một thẻ ở chế độ sửa; thẻ đang sửa còn thay đổi → hỏi lại */
  const requestEdit = useCallback(
    (section) => {
      if (editing && editing !== section && dirty) {
        setPendingSection(section);
        return;
      }
      setEditing(section);
      setDirty(false);
    },
    [editing, dirty],
  );

  const cancelEdit = () => {
    setEditing(null);
    setDirty(false);
  };

  /** Gọi API sửa hồ sơ (trả về toàn bộ hồ sơ) → cập nhật trang + mức hoàn thiện ngay */
  const save = useCallback(
    async (apiCall, section, { message, keepEditing = false } = {}) => {
      try {
        const next = await apiCall();
        query.setData(next);
        if (!keepEditing) {
          setEditing(null);
          setDirty(false);
        }
        toast.success(message ?? vi.student.saved);
        refreshOverview();
        return { ok: true };
      } catch (err) {
        if (isVersionConflict(err)) {
          setConflict(true);
          return { ok: false };
        }
        if (err?.status === 422) {
          const fields = getFieldErrors(err);
          if (!Object.keys(fields).length) toast.error(err.message);
          return { ok: false, fields };
        }
        toast.error(err?.message || vi.student.saveFailed);
        return { ok: false };
      }
    },
    [query, toast, refreshOverview],
  );

  const pick = (section) => {
    scrollToSection(section);
    if (EDITABLE.includes(section)) requestEdit(section);
  };

  // Liên kết sâu ?muc=<mục> (ví dụ từ "Hoàn thiện hồ sơ" ở Trang của tôi): cuộn tới và mở mục đó một lần
  const [searchParams, setSearchParams] = useSearchParams();
  const deepSection = searchParams.get('muc');
  const deepHandled = useRef(false);
  useEffect(() => {
    if (!data || deepHandled.current || !SECTIONS.includes(deepSection)) return;
    deepHandled.current = true;
    setTimeout(() => {
      scrollToSection(deepSection);
      if (EDITABLE.includes(deepSection)) setEditing(deepSection);
    }, 150);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('muc');
        return next;
      },
      { replace: true },
    );
  }, [data, deepSection, setSearchParams]);

  // Mục lục: scrollspy (≥ 992px)
  const ready = Boolean(data) && isDesktop;
  useEffect(() => {
    if (!ready || !document.getElementById('profile-toc')) return undefined;
    const spy = new ScrollSpy(document.body, { target: '#profile-toc', rootMargin: '0px 0px -60%' });
    return () => spy.dispose();
  }, [ready]);

  const header = <PageHeader title={t.title} />;
  const note = (
    <div className="alert alert-light border d-flex gap-2 align-items-start" role="note">
      <i className="bi bi-camera text-primary mt-1" aria-hidden="true" />
      <span>{vi.student.snapshotNote}</span>
    </div>
  );

  if (query.error && !data) {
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
  if (!data) {
    return (
      <>
        {header}
        {note}
        <ProfileSkeleton />
      </>
    );
  }

  const missingSections = new Set(data.completeness.missing.map((m) => m.section));
  const cardProps = (section) => ({
    data,
    editing: editing === section,
    onEdit: () => requestEdit(section),
    onCancel: cancelEdit,
    setDirty,
    save,
  });

  return (
    <>
      {header}
      {note}

      {conflict && (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2" role="alert">
          <span className="me-auto">{vi.student.conflict}</span>
          <button
            type="button"
            className="btn btn-sm btn-warning"
            onClick={() => {
              setConflict(false);
              cancelEdit();
              query.reload();
            }}
          >
            {vi.student.reload}
          </button>
        </div>
      )}

      {data.isNew && (
        <div className="alert alert-primary d-flex flex-wrap align-items-center gap-3" role="region" aria-label={t.welcomeTitle}>
          <i className="bi bi-stars fs-3" aria-hidden="true" />
          <div className="me-auto">
            <div className="fw-semibold">{t.welcomeTitle}</div>
            <div className="small">{t.welcomeText}</div>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setQuickOpen(true)}>
            <i className="bi bi-lightning-charge me-1" aria-hidden="true" />
            {t.quickFill}
          </button>
        </div>
      )}

      <div className="row g-4">
        {isDesktop && (
          <aside className="col-lg-3">
            <div className="profile-aside">
              <CompletenessCard completeness={data.completeness} onPick={pick} />
              <nav id="profile-toc" aria-label={t.toc} className="list-group profile-toc">
                {SECTIONS.map((section) => {
                  const done = !missingSections.has(section);
                  return (
                    <a
                      key={section}
                      href={`#profile-${section}`}
                      className="list-group-item list-group-item-action d-flex align-items-center gap-2"
                      onClick={(e) => {
                        e.preventDefault();
                        scrollToSection(section);
                      }}
                    >
                      <i className={`bi ${done ? 'bi-check-circle-fill text-success' : 'bi-circle text-body-tertiary'}`} aria-hidden="true" />
                      <span className="flex-grow-1">{t.sections[section]}</span>
                      <span className="visually-hidden">({done ? t.complete : t.incomplete})</span>
                    </a>
                  );
                })}
              </nav>
            </div>
          </aside>
        )}

        <div className={isDesktop ? 'col-lg-9' : 'col-12'}>
          {!isDesktop && <CompletenessCard completeness={data.completeness} onPick={pick} collapsible />}
          <BasicCard {...cardProps('basic')} />
          <EducationCard {...cardProps('education')} />
          <BioCard {...cardProps('bio')} />
          <SkillsCard {...cardProps('skills')} />
          <ExperiencesCard {...cardProps('experiences')} />
          <CvsCard data={data} save={save} onProfile={(next) => query.setData(next)} />
          <PreferencesCard {...cardProps('preferences')} />
          <AvailabilityCard data={data} />
          <PrivacyCard data={data} save={save} />
        </div>
      </div>

      <ConfirmDialog
        show={Boolean(pendingSection)}
        tone="danger"
        title={t.leaveEditTitle}
        description={t.leaveEditText}
        confirmLabel={t.leaveEditConfirm}
        onConfirm={() => {
          setEditing(pendingSection);
          setDirty(false);
          setPendingSection(null);
        }}
        onCancel={() => setPendingSection(null)}
      />
      <QuickProfileModal
        show={quickOpen}
        onHide={() => setQuickOpen(false)}
        onDone={(profile) => {
          setQuickOpen(false);
          if (profile) query.setData(profile);
          else query.reload();
          refreshOverview();
        }}
      />
      {leaveDialog}
    </>
  );
}
