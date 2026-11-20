import { useRef, useState } from 'react';
import { uploadFile } from '../../api/filesApi';
import { createCv } from '../../api/studentApi';
import { MAX_UPLOAD_BYTES } from '../../config';
import vi from '../../i18n/vi';

const t = vi.studentProfile.cv;

/**
 * Tải CV: chọn tệp → kiểm tra PDF ≤ 10 MB → POST /files (purpose cv, có tiến trình) → POST /student/cvs.
 * Trả về hồ sơ đầy đủ mới (CV đầu tiên tự thành mặc định ở server).
 * @param {{ onUploaded: (profile: object, cv: object) => void, onError: (message: string) => void }} handlers
 */
export default function useCvUpload({ onUploaded, onError }) {
  const inputRef = useRef(null);
  const [progress, setProgress] = useState(null);

  const pick = () => inputRef.current?.click();

  const handleChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) return onError(t.onlyPdf);
    if (file.size > MAX_UPLOAD_BYTES) return onError(t.tooLarge);
    setProgress(0);
    try {
      const uploaded = await uploadFile(file, 'cv', setProgress);
      const title = file.name.replace(/\.pdf$/i, '').slice(0, 150) || 'CV';
      const profile = await createCv(uploaded.id, title);
      const cv = profile.cvs.find((c) => c.fileId === uploaded.id) ?? null;
      onUploaded(profile, cv);
    } catch (err) {
      onError(err?.code === 'MAX_CVS' ? err.message : err?.message || vi.student.saveFailed);
    } finally {
      setProgress(null);
    }
    return undefined;
  };

  const input = { ref: inputRef, type: 'file', accept: '.pdf,application/pdf', className: 'd-none', onChange: handleChange, 'aria-label': t.upload };

  return { pick, progress, inputProps: input };
}
