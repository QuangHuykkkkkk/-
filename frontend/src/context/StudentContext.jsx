import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSavedJobIds, getStudentOverview, saveJob, unsaveJob } from '../api/studentApi';
import useAuth from '../hooks/useAuth';
import useToast from '../hooks/useToast';
import vi from '../i18n/vi';
import { StudentContext } from './student-context';

/**
 * Dữ liệu dùng chung khi người dùng là sinh viên:
 *  - savedIds: id các tin đã lưu (một lần gọi GET /student/saved-jobs/ids) → mọi JobCard biết trạng thái tim
 *  - toggleSave(jobId): cập nhật lạc quan, lỗi thì trả về trạng thái cũ + Toast
 *  - overview: số đơn có cập nhật mới… cho badge menu "Đơn ứng tuyển"
 * Người dùng không phải sinh viên: savedIds rỗng, không gọi API.
 */
export function StudentProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const isStudent = user?.role === 'student';
  const [savedIds, setSavedIds] = useState(() => new Set());
  const [overview, setOverview] = useState(null);
  const savedRef = useRef(savedIds);
  savedRef.current = savedIds;

  const refreshOverview = useCallback(() => {
    if (!isStudent) return Promise.resolve(null);
    return getStudentOverview()
      .then((data) => {
        setOverview(data);
        return data;
      })
      .catch(() => null);
  }, [isStudent]);

  useEffect(() => {
    if (!isStudent) {
      setSavedIds(new Set());
      setOverview(null);
      return undefined;
    }
    let active = true;
    getSavedJobIds()
      .then((ids) => active && setSavedIds(new Set((ids ?? []).map(Number))))
      .catch(() => {});
    refreshOverview();
    return () => {
      active = false;
    };
  }, [isStudent, user?.id, refreshOverview]);

  const setSaved = useCallback((jobId, saved) => {
    setSavedIds((current) => {
      const next = new Set(current);
      if (saved) next.add(Number(jobId));
      else next.delete(Number(jobId));
      return next;
    });
  }, []);

  /** Lưu / bỏ lưu (lạc quan). Trả Promise<boolean> trạng thái sau cùng. */
  const toggleSave = useCallback(
    async (jobId, { silent = false } = {}) => {
      const id = Number(jobId);
      const wasSaved = savedRef.current.has(id);
      setSaved(id, !wasSaved);
      try {
        if (wasSaved) await unsaveJob(id);
        else await saveJob(id);
        setOverview((o) => (o ? { ...o, savedJobs: Math.max(0, (o.savedJobs ?? 0) + (wasSaved ? -1 : 1)) } : o));
        if (!silent) toast.success(wasSaved ? vi.saveJob.unsaved : vi.saveJob.saved);
        return !wasSaved;
      } catch {
        setSaved(id, wasSaved);
        toast.error(vi.saveJob.failed);
        return wasSaved;
      }
    },
    [setSaved, toast],
  );

  const value = useMemo(
    () => ({ isStudent, savedIds, isSaved: (id) => savedIds.has(Number(id)), toggleSave, setSaved, overview, refreshOverview }),
    [isStudent, savedIds, toggleSave, setSaved, overview, refreshOverview],
  );

  return <StudentContext.Provider value={value}>{children}</StudentContext.Provider>;
}
