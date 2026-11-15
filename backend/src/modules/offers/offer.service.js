import { notifyUser } from '../../services/notify.js';
import ApiError from '../../utils/ApiError.js';
import * as applicationRepository from '../applications/application.repository.js';
import { loadEmployerApplication, requireEmployerProfile, toOffer } from '../applications/application.service.js';
import * as offerRepository from './offer.repository.js';

/**
 * Đề nghị nhận việc.
 *   NTD gửi (hồ sơ → "Đã gửi đề nghị") → SV nhận (hồ sơ → "Đã tuyển") / từ chối (hồ sơ → "Từ chối đề nghị")
 *   NTD thu hồi hoặc quá hạn trả lời → hồ sơ quay về danh sách ngắn.
 * Mức lương chỉ mang tính thông tin, không thấp hơn lương tối thiểu; hệ thống không tính / trả lương.
 */

const OFFERABLE = ['REVIEWING', 'SHORTLISTED', 'INTERVIEWING'];
const STATUSES = { pending: 'PENDING', accepted: 'ACCEPTED', declined: 'DECLINED', expired: 'EXPIRED', withdrawn: 'WITHDRAWN' };

const str = (value) => (typeof value === 'string' ? value.trim() : '');
const vnDate = (date) => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' }).format(date);

const toListItem = (offer) => ({
  ...toOffer(offer),
  candidate: {
    name: offer.application.studentProfile.user.fullName || offer.application.studentProfile.user.email,
    email: offer.application.studentProfile.user.email,
    phone: offer.application.studentProfile.user.phone,
  },
  job: { id: offer.application.jobPost.id, title: offer.application.jobPost.title },
});

const studentOf = (offer) => offer.application.studentProfile.user;
const employerUserOf = (offer) => offer.application.jobPost.employerProfile.userId;

const loadEmployerOffer = async (userId, id) => {
  const profile = await requireEmployerProfile(userId);
  const offer = await offerRepository.findById(Number(id));
  if (!offer || offer.application.jobPost.employerProfileId !== profile.id) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy đề nghị');
  return offer;
};

const loadStudentOffer = async (userId, id) => {
  await applicationRepository.expireOffers();
  const offer = await offerRepository.findById(Number(id));
  if (!offer || studentOf(offer).id !== userId) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy đề nghị');
  return offer;
};

// ----- Nhà tuyển dụng -----

/** GET /employers/me/offers?status= */
export const listForEmployer = async (userId, { status } = {}) => {
  const profile = await requireEmployerProfile(userId);
  await applicationRepository.expireOffers();
  const [items, counts] = await Promise.all([
    offerRepository.listForEmployer(profile.id, STATUSES[status] ?? null),
    offerRepository.countByStatus(profile.id),
  ]);
  return {
    items: items.map(toListItem),
    counts: Object.fromEntries(Object.entries(STATUSES).map(([api, db]) => [api, counts[db] ?? 0])),
  };
};

/** POST /employers/me/applications/:applicationId/offers */
export const create = async (userId, applicationId, body) => {
  await applicationRepository.expireOffers();
  const { app } = await loadEmployerApplication(userId, applicationId);
  if (!OFFERABLE.includes(app.status)) throw new ApiError(409, 'INVALID_STATUS', 'Không thể gửi đề nghị cho hồ sơ ở trạng thái này');
  if (await offerRepository.findPendingForApplication(app.id)) throw new ApiError(409, 'OFFER_EXISTS', 'Ứng viên đang có một đề nghị chờ phản hồi');

  const salaryType = body.salaryType.toUpperCase();
  const offer = await offerRepository.create({
    applicationId: app.id,
    startDate: new Date(`${body.startDate}T00:00:00Z`),
    salaryType,
    offeredSalary: salaryType === 'NEGOTIABLE' ? null : Number(body.offeredSalary),
    workSchedule: str(body.workSchedule) || null,
    message: str(body.message) || null,
    expiresAt: new Date(`${body.expiresAt}T23:59:59+07:00`),
  });
  await applicationRepository.changeStatus({ id: app.id, from: OFFERABLE, to: 'OFFERED', actorId: userId, note: 'Gửi đề nghị nhận việc' });
  await notifyUser(app.studentProfile.user.id, 'JOB_OFFER', {
    title: 'Bạn nhận được đề nghị nhận việc',
    content: `${app.jobPost.employerProfile.companyName} đề nghị bạn nhận việc "${app.jobPost.title}", bắt đầu ${vnDate(offer.startDate)}. Hạn trả lời: ${vnDate(offer.expiresAt)}.`,
    link: '/sinh-vien/don-ung-tuyen',
  });
  return toListItem(await offerRepository.findById(offer.id));
};

/** POST /employers/me/offers/:id/withdraw { reason } */
export const withdraw = async (userId, id, reason) => {
  const offer = await loadEmployerOffer(userId, id);
  const ok = await offerRepository.transition(offer.id, ['PENDING'], { status: 'WITHDRAWN', responseNote: str(reason) });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', 'Chỉ thu hồi được đề nghị đang chờ phản hồi');
  await applicationRepository.changeStatus({ id: offer.applicationId, from: ['OFFERED'], to: 'SHORTLISTED', actorId: userId, note: `Thu hồi đề nghị: ${str(reason)}` });
  await notifyUser(studentOf(offer).id, 'JOB_OFFER', {
    title: 'Đề nghị nhận việc đã bị thu hồi',
    content: `${offer.application.jobPost.employerProfile.companyName} thu hồi đề nghị "${offer.application.jobPost.title}": ${str(reason)}`,
    link: '/sinh-vien/don-ung-tuyen',
  });
  return toListItem(await offerRepository.findById(offer.id));
};

// ----- Sinh viên -----

const respond = async (userId, id, accept, note) => {
  const offer = await loadStudentOffer(userId, id);
  const ok = await offerRepository.transition(offer.id, ['PENDING'], {
    status: accept ? 'ACCEPTED' : 'DECLINED',
    responseNote: str(note) || null,
    respondedAt: new Date(),
  });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', 'Đề nghị này không còn chờ phản hồi (đã hết hạn hoặc đã thu hồi)');

  await applicationRepository.changeStatus({
    id: offer.applicationId,
    from: ['OFFERED'],
    to: accept ? 'HIRED' : 'REJECTED',
    actorId: userId,
    note: accept ? 'Ứng viên nhận việc' : `Ứng viên từ chối đề nghị${str(note) ? `: ${str(note)}` : ''}`,
  });

  const job = offer.application.jobPost;
  const name = studentOf(offer).fullName || studentOf(offer).email;
  let content = accept ? `${name} đã nhận việc "${job.title}".` : `${name} từ chối đề nghị "${job.title}". ${str(note)}`;
  if (accept) {
    const hired = await offerRepository.countHired(job.id);
    if (hired >= job.vacancies) content += ` Đã tuyển đủ ${job.vacancies}/${job.vacancies} người — bạn có thể đóng tin.`;
  }
  await notifyUser(employerUserOf(offer), 'OFFER_RESPONSE', {
    title: accept ? 'Ứng viên nhận việc' : 'Ứng viên từ chối đề nghị',
    content,
    link: `/ntd/ung-vien/${offer.applicationId}`,
  });
  return toOffer(await offerRepository.findById(offer.id));
};

/** POST /offers/:id/accept { note? } */
export const accept = (userId, id, note) => respond(userId, id, true, note);
/** POST /offers/:id/decline { note? } */
export const decline = (userId, id, note) => respond(userId, id, false, note);
