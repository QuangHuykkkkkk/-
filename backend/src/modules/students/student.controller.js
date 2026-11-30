import { ok } from '../../utils/http.js';
import { summary as applicationSummary } from '../applications/studentApplication.service.js';
import * as privacyService from './privacy.service.js';
import * as savedJobService from './savedJob.service.js';
import * as repo from './student.repository.js';
import * as studentService from './student.service.js';

const saved = { message: 'Đã lưu thay đổi' };

// ---------------- Hồ sơ ----------------

export const getProfile = async (req, res) => ok(res, await studentService.getProfile(req.user.id));

export const updateBasic = async (req, res) => ok(res, await studentService.updateBasic(req.user, req.body ?? {}), saved);

export const updateEducation = async (req, res) => ok(res, await studentService.updateEducation(req.user, req.body ?? {}), saved);

export const updateBio = async (req, res) => ok(res, await studentService.updateBio(req.user, req.body ?? {}), saved);

export const replaceSkills = async (req, res) => ok(res, await studentService.replaceSkills(req.user, req.body ?? {}), saved);

export const createExperience = async (req, res) =>
  ok(res, await studentService.createExperience(req.user, req.body ?? {}), { status: 201, message: 'Đã thêm kinh nghiệm' });

export const updateExperience = async (req, res) =>
  ok(res, await studentService.updateExperience(req.user, req.params.id, req.body ?? {}), saved);

export const deleteExperience = async (req, res) =>
  ok(res, await studentService.deleteExperience(req.user, req.params.id), { message: 'Đã xoá' });

export const createCv = async (req, res) =>
  ok(res, await studentService.createCv(req.user, req.body ?? {}), { status: 201, message: 'Đã thêm CV' });

export const updateCv = async (req, res) => ok(res, await studentService.updateCv(req.user, req.params.id, req.body ?? {}), saved);

export const archiveCv = async (req, res) => ok(res, await studentService.archiveCv(req.user, req.params.id), { message: 'Đã lưu trữ CV' });

export const restoreCv = async (req, res) => ok(res, await studentService.restoreCv(req.user, req.params.id), { message: 'Đã khôi phục CV' });

export const updatePreferences = async (req, res) => ok(res, await studentService.updatePreferences(req.user, req.body ?? {}), saved);

export const getPrivacy = async (req, res) => ok(res, await privacyService.getPrivacy(req.user));
export const updatePrivacy = async (req, res) => ok(res, await privacyService.updatePrivacy(req.user, req.body ?? {}), saved);
export const listProfileViews = async (req, res) => ok(res, await privacyService.listProfileViews(req.user, req.query));

export const getAvailability = async (req, res) => ok(res, await studentService.getAvailability(req.user));

export const replaceAvailability = async (req, res) =>
  ok(res, await studentService.replaceAvailability(req.user, req.body ?? {}), { message: 'Đã lưu lịch rảnh' });

/** GET /student/overview — số liệu cho menu khu sinh viên */
export const overview = async (req, res) => {
  const full = await studentService.loadFullProfile(req.user.id);
  const [apps, savedJobs] = await Promise.all([applicationSummary(full.id), repo.countSavedJobs(full.id)]);
  ok(res, { ...apps, savedJobs, completenessPct: studentService.computeCompleteness(full).pct });
};

// ---------------- Việc đã lưu ----------------

export const savedJobIds = async (req, res) => ok(res, await savedJobService.ids(req.user));

export const savedJobs = async (req, res) => ok(res, await savedJobService.list(req.user, req.query));

export const saveJob = async (req, res) => {
  await savedJobService.save(req.user, req.params.jobId);
  res.status(204).end();
};

export const unsaveJob = async (req, res) => {
  await savedJobService.unsave(req.user, req.params.jobId);
  res.status(204).end();
};

export const bulkUnsave = async (req, res) =>
  ok(res, await savedJobService.bulkDelete(req.user, req.body ?? {}), { message: 'Đã bỏ lưu' });
