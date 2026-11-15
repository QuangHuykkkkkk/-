import { notifyUser } from '../../services/notify.js';
import ApiError from '../../utils/ApiError.js';
import * as applicationRepository from '../applications/application.repository.js';
import { loadEmployerApplication, requireEmployerProfile, toInterview } from '../applications/application.service.js';
import * as interviewRepository from './interview.repository.js';

/**
 * Lịch phỏng vấn.
 *   SCHEDULED ──SV xác nhận──▶ CONFIRMED
 *   SCHEDULED / CONFIRMED ──SV xin đổi lịch──▶ RESCHEDULE_REQUESTED ──NTD đồng ý──▶ CONFIRMED (giờ mới)
 *                                                                 └─NTD không đồng ý──▶ SCHEDULED (giờ cũ)
 *   NTD dời lịch → SCHEDULED (SV xác nhận lại) · NTD huỷ → CANCELLED · đã diễn ra → COMPLETED
 * Hẹn phỏng vấn → hồ sơ sang "Mời phỏng vấn". Mỗi hồ sơ chỉ có một lịch đang hiệu lực.
 */

const SCHEDULABLE = ['SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING'];
const MODE_LABEL = { ONLINE: 'trực tuyến', OFFLINE: 'trực tiếp', PHONE: 'qua điện thoại' };

const str = (value) => (typeof value === 'string' ? value.trim() : '');
const vnTime = (date) =>
  new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }).format(date);

/** Dữ liệu buổi phỏng vấn kèm ứng viên + tin (cho trang Lịch phỏng vấn) */
const toListItem = (interview) => ({
  ...toInterview(interview),
  candidate: {
    name: interview.application.studentProfile.user.fullName || interview.application.studentProfile.user.email,
    email: interview.application.studentProfile.user.email,
    phone: interview.application.studentProfile.user.phone,
  },
  job: { id: interview.application.jobPost.id, title: interview.application.jobPost.title },
  applicationStatus: interview.application.status.toLowerCase(),
});

const fields = (body) => ({
  scheduledAt: new Date(body.scheduledAt),
  durationMinutes: Number(body.durationMinutes ?? 30),
  mode: body.mode.toUpperCase(),
  location: str(body.location) || null,
  meetingUrl: body.mode === 'online' ? str(body.meetingUrl) : null,
  note: str(body.note) || null,
});

/** Không trùng giờ với buổi phỏng vấn khác của chính NTD */
const assertNoOverlap = async (employerProfileId, start, durationMinutes, excludeId) => {
  const end = start.getTime() + durationMinutes * 60000;
  const nearby = await interviewRepository.findNearby(employerProfileId, start, excludeId);
  const clash = nearby.find((i) => {
    const s = i.scheduledAt.getTime();
    return s < end && s + i.durationMinutes * 60000 > start.getTime();
  });
  if (clash) {
    const who = clash.application.studentProfile.user.fullName || clash.application.studentProfile.user.email;
    throw new ApiError(409, 'TIME_CONFLICT', `Trùng giờ với buổi phỏng vấn ${who} lúc ${vnTime(clash.scheduledAt)}`, {}, {
      scheduledAt: `Trùng giờ với buổi phỏng vấn ${who} lúc ${vnTime(clash.scheduledAt)}`,
    });
  }
};

const loadEmployerInterview = async (userId, id) => {
  const profile = await requireEmployerProfile(userId);
  const interview = await interviewRepository.findById(Number(id));
  if (!interview || interview.application.jobPost.employerProfileId !== profile.id) {
    throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy lịch phỏng vấn');
  }
  return { profile, interview };
};

const loadStudentInterview = async (userId, id) => {
  const interview = await interviewRepository.findById(Number(id));
  if (!interview || interview.application.studentProfile.user.id !== userId) {
    throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy lịch phỏng vấn');
  }
  return interview;
};

const studentOf = (interview) => interview.application.studentProfile.user;
const employerUserOf = (interview) => interview.application.jobPost.employerProfile.userId;
const reload = async (id) => toListItem(await interviewRepository.findById(id));

// ==================================================================
// Nhà tuyển dụng
// ==================================================================

/** GET /employers/me/interviews?scope=upcoming|requests|past */
export const listForEmployer = async (userId, { scope = 'upcoming' } = {}) => {
  const profile = await requireEmployerProfile(userId);
  const key = ['upcoming', 'requests', 'past'].includes(scope) ? scope : 'upcoming';
  const [items, counts] = await Promise.all([
    interviewRepository.listForEmployer(profile.id, key),
    interviewRepository.countByScope(profile.id),
  ]);
  return { items: items.map(toListItem), counts };
};

/** POST /employers/me/applications/:applicationId/interviews */
export const create = async (userId, applicationId, body) => {
  const { profile, app } = await loadEmployerApplication(userId, applicationId);
  if (!SCHEDULABLE.includes(app.status)) {
    throw new ApiError(409, 'INVALID_STATUS', 'Không thể hẹn phỏng vấn với hồ sơ ở trạng thái này');
  }
  if (await interviewRepository.findActiveForApplication(app.id)) {
    throw new ApiError(409, 'INTERVIEW_EXISTS', 'Ứng viên đã có lịch phỏng vấn đang hiệu lực. Hãy dời hoặc huỷ lịch đó.');
  }
  const data = fields(body);
  await assertNoOverlap(profile.id, data.scheduledAt, data.durationMinutes);

  const interview = await interviewRepository.create({ applicationId: app.id, ...data });
  if (app.status !== 'INTERVIEWING') {
    await applicationRepository.changeStatus({ id: app.id, from: SCHEDULABLE, to: 'INTERVIEWING', actorId: userId, note: `Hẹn phỏng vấn ${vnTime(data.scheduledAt)}` });
  }
  await notifyUser(app.studentProfile.user.id, 'INTERVIEW_INVITATION', {
    title: 'Bạn được mời phỏng vấn',
    content: `${app.jobPost.employerProfile.companyName} mời bạn phỏng vấn ${MODE_LABEL[data.mode]} vị trí "${app.jobPost.title}" lúc ${vnTime(data.scheduledAt)}. Hãy xác nhận tham gia.`,
    link: '/sinh-vien/don-ung-tuyen',
  });
  return reload(interview.id);
};

/** PUT /employers/me/interviews/:id — dời lịch / sửa thông tin → sinh viên xác nhận lại */
export const update = async (userId, id, body) => {
  const { profile, interview } = await loadEmployerInterview(userId, id);
  const data = fields(body);
  await assertNoOverlap(profile.id, data.scheduledAt, data.durationMinutes, interview.id);
  const ok = await interviewRepository.transition(interview.id, interviewRepository.ACTIVE, { ...data, status: 'SCHEDULED', confirmedAt: null });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', 'Chỉ sửa được lịch phỏng vấn chưa diễn ra / chưa huỷ');
  await interviewRepository.closePendingRequests(interview.id, 'CANCELLED', 'Nhà tuyển dụng đã đặt lịch mới');
  await notifyUser(studentOf(interview).id, 'INTERVIEW_UPDATED', {
    title: 'Lịch phỏng vấn thay đổi',
    content: `Lịch phỏng vấn "${interview.application.jobPost.title}" đổi sang ${vnTime(data.scheduledAt)}. Vui lòng xác nhận lại.`,
    link: '/sinh-vien/don-ung-tuyen',
  });
  return reload(interview.id);
};

/** Hồ sơ không còn lịch nào đang hiệu lực → quay về danh sách ngắn */
const afterInterviewEnds = async (interview, userId, note) => {
  if (interview.application.status === 'INTERVIEWING' && !(await interviewRepository.countActiveForApplication(interview.application.id))) {
    await applicationRepository.changeStatus({ id: interview.application.id, from: ['INTERVIEWING'], to: 'SHORTLISTED', actorId: userId, note });
  }
};

/** POST /employers/me/interviews/:id/cancel { reason } */
export const cancel = async (userId, id, reason) => {
  const { interview } = await loadEmployerInterview(userId, id);
  const ok = await interviewRepository.transition(interview.id, interviewRepository.ACTIVE, { status: 'CANCELLED' });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', 'Lịch phỏng vấn này không huỷ được');
  await interviewRepository.closePendingRequests(interview.id, 'CANCELLED', 'Lịch phỏng vấn đã bị huỷ');
  await afterInterviewEnds(interview, userId, `Huỷ phỏng vấn: ${str(reason)}`);
  await notifyUser(studentOf(interview).id, 'INTERVIEW_UPDATED', {
    title: 'Lịch phỏng vấn bị huỷ',
    content: `Nhà tuyển dụng huỷ lịch phỏng vấn "${interview.application.jobPost.title}" (${vnTime(interview.scheduledAt)}): ${str(reason)}`,
    link: '/sinh-vien/don-ung-tuyen',
  });
  return reload(interview.id);
};

/** POST /employers/me/interviews/:id/complete — đánh dấu đã phỏng vấn (sau giờ hẹn) */
export const complete = async (userId, id) => {
  const { interview } = await loadEmployerInterview(userId, id);
  if (interview.scheduledAt > new Date()) throw new ApiError(409, 'NOT_YET', 'Buổi phỏng vấn chưa diễn ra');
  const ok = await interviewRepository.transition(interview.id, ['SCHEDULED', 'CONFIRMED'], { status: 'COMPLETED' });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', 'Chỉ đánh dấu được buổi phỏng vấn đã hẹn / đã xác nhận');
  return reload(interview.id);
};

/** POST /employers/me/interviews/:id/reschedule-response { accept, note } */
export const respondRequest = async (userId, id, { accept, note }) => {
  const { profile, interview } = await loadEmployerInterview(userId, id);
  const request = interview.rescheduleRequests.find((r) => r.status === 'PENDING');
  if (interview.status !== 'RESCHEDULE_REQUESTED' || !request) {
    throw new ApiError(409, 'INVALID_STATUS', 'Không có yêu cầu đổi lịch nào đang chờ');
  }
  if (accept) {
    if (request.proposedAt < new Date()) throw new ApiError(409, 'PROPOSAL_PASSED', 'Thời gian sinh viên đề xuất đã qua. Hãy dời lịch sang giờ khác.');
    await assertNoOverlap(profile.id, request.proposedAt, interview.durationMinutes, interview.id);
    await interviewRepository.transition(interview.id, ['RESCHEDULE_REQUESTED'], {
      scheduledAt: request.proposedAt,
      status: 'CONFIRMED',
      confirmedAt: new Date(),
    });
  } else {
    await interviewRepository.transition(interview.id, ['RESCHEDULE_REQUESTED'], { status: 'SCHEDULED', confirmedAt: null });
  }
  await interviewRepository.closePendingRequests(interview.id, accept ? 'ACCEPTED' : 'REJECTED', str(note) || null);
  await notifyUser(studentOf(interview).id, 'INTERVIEW_UPDATED', {
    title: accept ? 'Nhà tuyển dụng đồng ý đổi lịch' : 'Nhà tuyển dụng không đồng ý đổi lịch',
    content: accept
      ? `Lịch phỏng vấn "${interview.application.jobPost.title}" đổi sang ${vnTime(request.proposedAt)}.`
      : `Lịch phỏng vấn "${interview.application.jobPost.title}" giữ nguyên ${vnTime(interview.scheduledAt)}. ${str(note)}`,
    link: '/sinh-vien/don-ung-tuyen',
  });
  return reload(interview.id);
};

// ==================================================================
// Sinh viên
// ==================================================================

/** POST /interviews/:id/confirm */
export const confirm = async (userId, id) => {
  const interview = await loadStudentInterview(userId, id);
  const ok = await interviewRepository.transition(interview.id, ['SCHEDULED'], { status: 'CONFIRMED', confirmedAt: new Date() });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', 'Lịch phỏng vấn này không cần xác nhận');
  await notifyUser(employerUserOf(interview), 'INTERVIEW_UPDATED', {
    title: 'Ứng viên xác nhận phỏng vấn',
    content: `${studentOf(interview).fullName || studentOf(interview).email} xác nhận tham gia phỏng vấn lúc ${vnTime(interview.scheduledAt)}.`,
    link: '/ntd/lich-phong-van',
  });
  return toInterview(await interviewRepository.findById(interview.id));
};

/** POST /interviews/:id/reschedule-request { proposedAt, reason } */
export const requestReschedule = async (userId, id, { proposedAt, reason }) => {
  const interview = await loadStudentInterview(userId, id);
  const ok = await interviewRepository.transition(interview.id, ['SCHEDULED', 'CONFIRMED'], { status: 'RESCHEDULE_REQUESTED' });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', 'Lịch phỏng vấn này không đổi được (đã có yêu cầu đang chờ hoặc đã kết thúc)');
  await interviewRepository.createRequest({ interviewId: interview.id, proposedAt: new Date(proposedAt), reason: str(reason) });
  await notifyUser(employerUserOf(interview), 'INTERVIEW_RESCHEDULE_REQUESTED', {
    title: 'Ứng viên xin đổi lịch phỏng vấn',
    content: `${studentOf(interview).fullName || studentOf(interview).email} đề xuất ${vnTime(new Date(proposedAt))}: ${str(reason)}`,
    link: '/ntd/lich-phong-van?tab=requests',
  });
  return toInterview(await interviewRepository.findById(interview.id));
};


