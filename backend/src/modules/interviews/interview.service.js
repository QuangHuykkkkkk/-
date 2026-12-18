import { HIRING_CONFIG, INTERVIEW_NOTE_TEMPLATES } from '../../config/hiring.js';
import { getCatalogLookup } from '../../services/catalogLookup.js';
import { idempotent } from '../../services/idempotency.js';
import { createOutbox } from '../../services/notifier.js';
import { scheduleOverlap, toMinutes } from '../../services/schedule.js';
import { change } from '../../services/audit.js';
import ApiError from '../../utils/ApiError.js';
import { isIsoDate } from '../../utils/date.js';
import {
  INTERVIEW_MODE_TO_DB,
  INTERVIEW_RESULT_TO_DB,
  INTERVIEW_STATUSES_API,
  OPEN_INTERVIEW_STATUSES,
} from '../../utils/enums.js';
import { notFound, toBool, toId, toIdList, validationError, versionConflict } from '../../utils/http.js';
import { trimText } from '../../utils/text.js';
import {
  addDays,
  addMinutes,
  formatRangeVn,
  overlaps,
  parseInstant,
  vnDateTime,
  vnParts,
  vnStartOfDay,
  vnStartOfWeek,
} from '../../utils/vnTime.js';
import { employerActor, loadEmployerApplication } from '../applications/employerApplication.service.js';
import {
  auditInterview,
  changeApplicationStatus,
  concurrentChangeError,
  employerAllowedActions,
  employerInterviewActions,
  endsAtOf,
  INTERVIEWABLE_FROM,
  presentEmployerInterview,
  presentRescheduleRequest,
  presentStudentInterview,
  studentInterviewActions,
  transitionNotAllowed,
} from '../applications/hiring.js';
import { employerContext, jobSlug, resolveContent, rowToContent } from '../jobs/job.presenter.js';
import { ensureStudentProfile } from '../students/student.service.js';
import * as repo from './interview.repository.js';

/**
 * Lịch phỏng vấn (Đợt 3 — Bước 2): NTD tạo / sửa / huỷ lịch, xử lý yêu cầu đổi giờ, ghi kết quả;
 * SV xem lịch, xác nhận, xin đổi giờ. Giờ hiển thị theo Asia/Ho_Chi_Minh.
 */

const MODE_LABEL = { ONLINE: 'Trực tuyến', OFFLINE: 'Trực tiếp', PHONE: 'Qua điện thoại' };
const DAY_MS = 86_400_000;

const interviewNotFound = () => notFound('Không tìm thấy lịch phỏng vấn');

const notEditable = (interview, message = 'Lịch phỏng vấn vừa thay đổi, vui lòng tải lại') =>
  new ApiError(409, 'INTERVIEW_NOT_EDITABLE', message, { currentStatus: interview.status.toLowerCase() });

const candidateOf = (application) => ({
  applicationId: application.id,
  name: application.profileSnapshot?.fullName || 'Ứng viên',
  avatarUrl: application.profileSnapshot?.avatarUrl ?? null,
});

const jobOf = (application) => ({ id: application.jobPost.id, title: application.jobPost.title, slug: jobSlug(application.jobPost.title) });

const placeVars = (i) => ({
  hinhThuc: MODE_LABEL[i.mode],
  nhanDiaDiem: i.mode === 'ONLINE' ? 'Link họp' : 'Địa chỉ',
  diaDiem: (i.mode === 'ONLINE' ? i.meetingUrl : i.location) || '—',
});

export const emailVars = (i, application) => ({
  tenUngVien: application.profileSnapshot?.fullName || 'bạn',
  tenNTD: application.jobPost.employerProfile.companyName,
  tenViec: application.jobPost.title,
  vong: i.roundNo,
  thoiGian: formatRangeVn(i.scheduledAt, endsAtOf(i)),
  ghiChu: i.note || 'Không có',
  ...placeVars(i),
});

// ---------------- Kiểm tra dữ liệu ----------------

const isHttpsUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch {
    return false;
  }
};

/**
 * Body tạo / sửa lịch → dữ liệu ghi CSDL. Sửa: trường không gửi giữ nguyên giá trị cũ.
 * { startsAt, endsAt | durationMinutes, mode: onsite|online, locationAddress?, meetingUrl?, noteToCandidate? }
 */
const parseInterviewInput = (body, { existing = null, now = new Date() } = {}) => {
  const fields = {};
  const startsAt = body.startsAt === undefined && existing ? existing.scheduledAt : parseInstant(body.startsAt);
  if (!startsAt) fields.startsAt = 'Ngày giờ bắt đầu không hợp lệ';

  let duration = existing?.durationMinutes ?? 30;
  if (body.endsAt !== undefined && body.endsAt !== null) {
    const endsAt = parseInstant(body.endsAt);
    if (!endsAt) fields.endsAt = 'Giờ kết thúc không hợp lệ';
    else if (startsAt) duration = Math.round((endsAt - startsAt) / 60_000);
  } else if (body.durationMinutes !== undefined) {
    duration = Number(body.durationMinutes);
  }
  if (!fields.endsAt && (!Number.isInteger(duration) || duration < HIRING_CONFIG.interviewMinMinutes || duration > HIRING_CONFIG.interviewMaxMinutes)) {
    fields.durationMinutes = `Thời lượng từ ${HIRING_CONFIG.interviewMinMinutes} đến ${HIRING_CONFIG.interviewMaxMinutes} phút`;
  }
  const timeChanged = !existing || (startsAt && startsAt.getTime() !== existing.scheduledAt.getTime()) || duration !== existing.durationMinutes;
  if (startsAt && timeChanged && startsAt <= now) fields.startsAt = 'Thời gian phỏng vấn phải ở tương lai';

  const modeRaw = body.mode === undefined && existing ? null : body.mode;
  const mode = modeRaw === null ? existing.mode : INTERVIEW_MODE_TO_DB[modeRaw];
  if (!mode || mode === 'PHONE') fields.mode = 'Hình thức phải là trực tiếp (onsite) hoặc trực tuyến (online)';

  const pick = (key, current) => (body[key] === undefined ? current ?? '' : trimText(body[key]));
  const location = pick('locationAddress', existing?.location);
  const meetingUrl = pick('meetingUrl', existing?.meetingUrl);
  const note = pick('noteToCandidate', existing?.note);
  if (mode === 'OFFLINE') {
    if (!location) fields.locationAddress = 'Vui lòng nhập địa chỉ phỏng vấn';
    else if (location.length > 255) fields.locationAddress = 'Địa chỉ tối đa 255 ký tự';
  }
  if (mode === 'ONLINE') {
    if (!meetingUrl) fields.meetingUrl = 'Vui lòng nhập link họp';
    else if (meetingUrl.length > 500 || !isHttpsUrl(meetingUrl)) fields.meetingUrl = 'Link họp phải là địa chỉ https hợp lệ';
  }
  if (note.length > HIRING_CONFIG.interviewNoteMax) fields.noteToCandidate = `Ghi chú tối đa ${HIRING_CONFIG.interviewNoteMax} ký tự`;
  if (Object.keys(fields).length) throw validationError(fields);

  return {
    timeChanged,
    data: {
      scheduledAt: startsAt,
      durationMinutes: duration,
      mode,
      location: mode === 'OFFLINE' ? location : null,
      meetingUrl: mode === 'ONLINE' ? meetingUrl : null,
      note: note || null,
    },
  };
};

// ---------------- Cảnh báo mềm + gợi ý khung giờ ----------------

/** Khung giờ phỏng vấn nằm trọn trong lịch rảnh tuần của SV? */
const withinAvailability = (availability, start, end) => {
  const s = vnParts(start);
  const e = vnParts(end);
  const sameDay = s.isoDate === e.isoDate;
  const endsAtMidnight = !sameDay && e.minutes === 0 && end - start <= DAY_MS;
  if (!sameDay && !endsAtMidnight) return false;
  const slot = { dayOfWeek: s.dayOfWeek, start: s.hhmm, end: endsAtMidnight ? '23:59' : e.hhmm };
  return scheduleOverlap(availability, [slot]).slots[0]?.covered ?? false;
};

const conflictsIn = (rows, start, end, excludeId) =>
  rows.filter((r) => r.id !== excludeId && overlaps(start, end, r.scheduledAt, addMinutes(r.scheduledAt, r.durationMinutes)));

/**
 * Cảnh báo (không chặn): OUTSIDE_AVAILABILITY | EMPLOYER_CONFLICT | CANDIDATE_CONFLICT
 */
const computeWarnings = async ({ employerProfileId, studentProfileId, availability, start, end, excludeId = null }) => {
  const warnings = [];
  if (!withinAvailability(availability, start, end)) {
    warnings.push({ code: 'OUTSIDE_AVAILABILITY', message: 'Ứng viên không rảnh vào giờ này' });
  }
  const [mine, theirs] = await Promise.all([
    repo.busyInterviews({ employerProfileId, from: start, to: end }),
    repo.busyInterviews({ studentProfileId, from: start, to: end }),
  ]);
  const mineConflicts = conflictsIn(mine, start, end, excludeId);
  mineConflicts.forEach((c) => {
    const name = c.application.profileSnapshot?.fullName || 'ứng viên khác';
    warnings.push({
      code: 'EMPLOYER_CONFLICT',
      message: `Bạn đã có lịch với ${name} lúc ${vnParts(c.scheduledAt).hhmm}`,
      interviewId: c.id,
      candidateName: name,
      startsAt: c.scheduledAt,
    });
  });
  const mineIds = new Set(mineConflicts.map((c) => c.id));
  if (conflictsIn(theirs, start, end, excludeId).some((c) => !mineIds.has(c.id))) {
    warnings.push({ code: 'CANDIDATE_CONFLICT', message: 'Ứng viên đã có lịch phỏng vấn khác vào giờ này' });
  }
  return warnings;
};

const hhmmOf = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/**
 * 3–5 khung giờ trong lịch rảnh của SV ở N ngày tới, không trùng lịch khác của NTD / SV.
 * Mỗi khung rảnh lấy 1 giờ bắt đầu (làm tròn 30 phút); chọn rải đều các ngày.
 */
const buildSuggestions = async ({ availability, durationMinutes, days, employerProfileId, studentProfileId, now = new Date() }) => {
  if (!availability.length) return [];
  const until = addDays(vnStartOfDay(now), days + 1);
  const [mine, theirs] = await Promise.all([
    employerProfileId ? repo.busyInterviews({ employerProfileId, from: now, to: until }) : [],
    repo.busyInterviews({ studentProfileId, from: now, to: until }),
  ]);
  const busy = [...mine, ...theirs];
  const lead = addMinutes(now, HIRING_CONFIG.suggestionLeadMinutes);
  const perDay = [];
  for (let d = 0; d < days; d += 1) {
    const day = vnStartOfDay(now, d);
    const { isoDate, dayOfWeek } = vnParts(day);
    const found = [];
    availability
      .filter((s) => s.dayOfWeek === dayOfWeek)
      .forEach((slot) => {
        const slotEnd = toMinutes(slot.end, { isEnd: true });
        for (let t = Math.ceil(toMinutes(slot.start) / 30) * 30; t + durationMinutes <= slotEnd; t += 30) {
          const start = vnDateTime(isoDate, hhmmOf(t));
          const end = addMinutes(start, durationMinutes);
          if (start >= lead && !conflictsIn(busy, start, end, null).length) {
            found.push({ startsAt: start, endsAt: end, label: formatRangeVn(start, end) });
            break;
          }
        }
      });
    perDay.push(found);
  }
  const picked = [];
  for (let round = 0; picked.length < HIRING_CONFIG.suggestionMax && perDay.some((list) => list[round]); round += 1) {
    perDay.forEach((list) => {
      if (list[round] && picked.length < HIRING_CONFIG.suggestionMax) picked.push(list[round]);
    });
  }
  return picked.sort((a, b) => a.startsAt - b.startsAt);
};

/** Lịch rảnh hiện tại của SV; chưa khai thì dùng bản chụp lúc nộp */
const availabilityOf = async (application) => {
  const current = await repo.studentAvailability(application.studentProfileId);
  return current.length ? current : application.profileSnapshot?.availability ?? [];
};

const parseDuration = (value) => {
  const n = Number(value ?? 30);
  return Number.isInteger(n) && n >= HIRING_CONFIG.interviewMinMinutes && n <= HIRING_CONFIG.interviewMaxMinutes ? n : 30;
};

/** GET /employer/applications/:id/interview-suggestions?days=7&duration=30 */
export const suggestions = async (user, applicationIdParam, query = {}) => {
  const { profile } = await employerActor(user);
  const a = await loadEmployerApplication(profile, applicationIdParam);
  const days = Math.min(Math.max(Number.parseInt(query.days, 10) || HIRING_CONFIG.suggestionDays, 1), 14);
  return buildSuggestions({
    availability: await availabilityOf(a),
    durationMinutes: parseDuration(query.duration),
    days,
    employerProfileId: profile.id,
    studentProfileId: a.studentProfileId,
  });
};

/** GET /employer/applications/:id/interview-check?startsAt=&endsAt=&excludeInterviewId= → { warnings } */
export const check = async (user, applicationIdParam, query = {}) => {
  const { profile } = await employerActor(user);
  const a = await loadEmployerApplication(profile, applicationIdParam);
  const start = parseInstant(query.startsAt);
  const end = parseInstant(query.endsAt) ?? (start ? addMinutes(start, parseDuration(query.duration)) : null);
  if (!start || !end || end <= start) throw validationError({ startsAt: 'Thời gian không hợp lệ' });
  return {
    warnings: await computeWarnings({
      employerProfileId: profile.id,
      studentProfileId: a.studentProfileId,
      availability: await availabilityOf(a),
      start,
      end,
      excludeId: toId(query.excludeInterviewId),
    }),
  };
};

const nextRoundOf = (interviews) => Math.max(0, ...interviews.filter((i) => i.status !== 'CANCELLED').map((i) => i.roundNo)) + 1;

/** GET /employer/applications/:id/interview-draft — dữ liệu mở form tạo lịch */
export const draft = async (user, applicationIdParam) => {
  const { profile } = await employerActor(user);
  const a = await loadEmployerApplication(profile, applicationIdParam);
  const lookup = await getCatalogLookup();
  const job = resolveContent(rowToContent(a.jobPost), employerContext(a.jobPost.employerProfile, lookup), lookup);
  return {
    candidate: candidateOf({ ...a, jobPost: a.jobPost }),
    job: { id: a.jobPost.id, title: a.jobPost.title },
    roundNo: nextRoundOf(a.interviews),
    canSchedule: INTERVIEWABLE_FROM.includes(a.status),
    firstInterview: a.status !== 'INTERVIEWING',
    defaultAddress: job.addressText ?? '',
    durationOptions: HIRING_CONFIG.interviewDurations,
    noteTemplates: INTERVIEW_NOTE_TEMPLATES,
    suggestions: await buildSuggestions({
      availability: await availabilityOf(a),
      durationMinutes: 30,
      days: HIRING_CONFIG.suggestionDays,
      employerProfileId: profile.id,
      studentProfileId: a.studentProfileId,
    }),
    info: 'Ứng viên sẽ nhận thông báo và email. Nếu ứng viên chọn chia sẻ liên hệ khi được mời phỏng vấn, SĐT/email sẽ hiện ra cho bạn.',
  };
};

// ---------------- NTD: tạo / sửa / huỷ ----------------

const presentForEmployer = (interview, now = new Date()) => ({
  ...presentEmployerInterview(interview, { applicationStatus: interview.application.status, now }),
  candidate: candidateOf(interview.application),
  job: jobOf(interview.application),
});

/**
 * POST /employer/interviews { applicationId, startsAt, endsAt|durationMinutes, mode, locationAddress?, meetingUrl?, noteToCandidate? }
 * Lịch đầu tiên → đơn chuyển sang Mời phỏng vấn. → 201 { interview, warnings, application }
 */
export const create = async (user, body = {}) => {
  const ctx = await employerActor(user);
  const applicationId = toId(body.applicationId);
  if (!applicationId) throw validationError({ applicationId: 'Thiếu đơn ứng tuyển' });
  const a = await loadEmployerApplication(ctx.profile, applicationId);
  if (!INTERVIEWABLE_FROM.includes(a.status)) {
    throw transitionNotAllowed(a.status, 'Chỉ hẹn phỏng vấn được khi đơn đang xem xét hoặc đang phỏng vấn');
  }
  if (a.jobPost.status === 'HIDDEN') {
    throw new ApiError(409, 'JOB_HIDDEN', 'Tin tuyển dụng đã bị ẩn, không thể hẹn phỏng vấn qua tin này');
  }
  const now = new Date();
  const { data } = parseInterviewInput(body, { now });
  const end = addMinutes(data.scheduledAt, data.durationMinutes);
  const warnings = await computeWarnings({
    employerProfileId: ctx.profile.id,
    studentProfileId: a.studentProfileId,
    availability: await availabilityOf(a),
    start: data.scheduledAt,
    end,
  });
  const roundNo = nextRoundOf(a.interviews);

  const outbox = createOutbox();
  const created = await repo.transaction(async (tx) => {
    if (a.status !== 'INTERVIEWING') {
      const ok = await changeApplicationStatus(tx, a, 'INTERVIEWING', { actor: ctx.actor, note: `Mời phỏng vấn vòng ${roundNo}`, now });
      if (!ok) throw await concurrentChangeError(tx, a.id, INTERVIEWABLE_FROM);
    }
    const interview = await tx.interview.create({ data: { ...data, applicationId: a.id, roundNo, createdById: user.id } });
    const full = await repo.findInterview(interview.id, tx);
    await auditInterview(tx, full, full.application, 'interview.scheduled', {
      to: 'SCHEDULED',
      changes: [change('time', 'Thời gian', null, formatRangeVn(data.scheduledAt, end))],
    });
    await outbox.notify(tx, {
      userId: a.studentProfile.userId,
      type: 'interview.scheduled',
      title: `Lời mời phỏng vấn: ${a.jobPost.title}`,
      body: `${ctx.profile.companyName} mời bạn phỏng vấn vòng ${roundNo} lúc ${formatRangeVn(data.scheduledAt, end)}.`,
      linkUrl: '/sinh-vien/lich-phong-van',
      email: { vars: emailVars(full, full.application) },
    });
    return full;
  });
  outbox.flush();
  return { interview: presentForEmployer(created), warnings, application: { id: a.id, status: 'interviewing' } };
};

const loadForEmployer = async (profile, idParam) => {
  const id = toId(idParam);
  const interview = id ? await repo.findEmployerInterview(id, profile.id) : null;
  if (!interview) throw interviewNotFound();
  return interview;
};

/**
 * PUT /employer/interviews/:id { ...như tạo, version }
 * Đổi ngày giờ → trạng thái về "Chờ xác nhận", lưu giờ cũ; yêu cầu đổi giờ đang chờ được đóng lại.
 */
export const update = async (user, idParam, body = {}) => {
  const ctx = await employerActor(user);
  const interview = await loadForEmployer(ctx.profile, idParam);
  const version = Number(body.version);
  if (!Number.isInteger(version)) throw validationError({ version: 'Thiếu version' });
  if (!employerInterviewActions(interview, interview.application.status).includes('update')) throw notEditable(interview);
  if (version !== interview.version) throw versionConflict(interview.version);

  const now = new Date();
  const { data, timeChanged } = parseInterviewInput(body, { existing: interview, now });
  const end = addMinutes(data.scheduledAt, data.durationMinutes);
  const warnings = await computeWarnings({
    employerProfileId: ctx.profile.id,
    studentProfileId: interview.application.studentProfileId,
    availability: await availabilityOf(interview.application),
    start: data.scheduledAt,
    end,
    excludeId: interview.id,
  });

  const outbox = createOutbox();
  const updated = await repo.transaction(async (tx) => {
    const { count } = await tx.interview.updateMany({
      where: { id: interview.id, version: interview.version, status: { in: OPEN_INTERVIEW_STATUSES } },
      data: {
        ...data,
        version: { increment: 1 },
        ...(timeChanged && {
          previousScheduledAt: interview.scheduledAt,
          previousDurationMinutes: interview.durationMinutes,
          rescheduledAt: now,
          status: 'SCHEDULED',
          confirmedAt: null,
        }),
      },
    });
    if (!count) throw versionConflict((await tx.interview.findUnique({ where: { id: interview.id } }))?.version);
    if (timeChanged) {
      await tx.interviewRescheduleRequest.updateMany({
        where: { interviewId: interview.id, status: 'PENDING' },
        data: { status: 'CANCELLED', respondedAt: now, responseNote: 'Nhà tuyển dụng đã đề xuất giờ khác' },
      });
    }
    const full = await repo.findInterview(interview.id, tx);
    await auditInterview(tx, full, full.application, 'interview.updated', {
      from: interview.status,
      to: full.status,
      changes: [
        change('time', 'Thời gian', formatRangeVn(interview.scheduledAt, endsAtOf(interview)), formatRangeVn(full.scheduledAt, endsAtOf(full))),
        change('mode', 'Hình thức', MODE_LABEL[interview.mode], MODE_LABEL[full.mode]),
        change('location', 'Địa điểm', interview.location, full.location),
        change('meetingUrl', 'Link phỏng vấn', interview.meetingUrl, full.meetingUrl),
      ],
    });
    await outbox.notify(tx, {
      userId: full.application.studentProfile.userId,
      type: 'interview.updated',
      title: `Lịch phỏng vấn thay đổi: ${full.application.jobPost.title}`,
      body: timeChanged
        ? `Lịch mới: ${formatRangeVn(full.scheduledAt, endsAtOf(full))}. Bạn vui lòng xác nhận lại.`
        : 'Thông tin lịch phỏng vấn vừa được cập nhật.',
      linkUrl: '/sinh-vien/lich-phong-van',
      email: {
        vars: {
          ...emailVars(full, full.application),
          thoiGianCu: formatRangeVn(interview.scheduledAt, endsAtOf(interview)),
          ghiChuThayDoi: timeChanged ? 'Bạn vui lòng xác nhận lại lịch mới.' : 'Giờ phỏng vấn không thay đổi.',
        },
      },
    });
    return full;
  });
  outbox.flush();
  return { interview: presentForEmployer(updated), warnings };
};

/** POST /employer/interviews/:id/cancel { reason } (Idempotency-Key) */
export const cancel = async (user, idParam, body = {}, idempotencyKey) => {
  const ctx = await employerActor(user);
  const interview = await loadForEmployer(ctx.profile, idParam);
  const reason = trimText(body.reason);
  if (!reason) throw validationError({ reason: 'Vui lòng nhập lý do huỷ' });
  if (reason.length > HIRING_CONFIG.cancelReasonMax) throw validationError({ reason: `Lý do tối đa ${HIRING_CONFIG.cancelReasonMax} ký tự` });

  return idempotent(user, idempotencyKey, `interview.cancel:${interview.id}`, async () => {
    if (!employerInterviewActions(interview, interview.application.status).includes('cancel')) throw notEditable(interview);
    const now = new Date();
    const outbox = createOutbox();
    const updated = await repo.transaction(async (tx) => {
      const { count } = await tx.interview.updateMany({
        where: { id: interview.id, status: { in: OPEN_INTERVIEW_STATUSES } },
        data: { status: 'CANCELLED', cancelReason: reason, cancelledAt: now, version: { increment: 1 } },
      });
      if (!count) throw notEditable(interview);
      await tx.interviewRescheduleRequest.updateMany({
        where: { interviewId: interview.id, status: 'PENDING' },
        data: { status: 'CANCELLED', respondedAt: now, responseNote: 'Lịch phỏng vấn đã huỷ' },
      });
      const full = await repo.findInterview(interview.id, tx);
      await auditInterview(tx, full, full.application, 'interview.cancelled', {
        from: interview.status,
        to: 'CANCELLED',
        metadata: { reason: full.cancelReason },
      });
      await outbox.notify(tx, {
        userId: full.application.studentProfile.userId,
        type: 'interview.cancelled',
        title: `Lịch phỏng vấn đã huỷ: ${full.application.jobPost.title}`,
        body: `Lịch lúc ${formatRangeVn(full.scheduledAt, endsAtOf(full))} đã huỷ. Lý do: ${reason}`,
        linkUrl: `/sinh-vien/don-ung-tuyen/${full.applicationId}`,
        email: { vars: { ...emailVars(full, full.application), lyDo: reason } },
      });
      return full;
    });
    outbox.flush();
    return { interview: presentForEmployer(updated) };
  });
};

// ---------------- NTD: danh sách / chi tiết ----------------

/** Nhóm ngày: today | tomorrow | this_week | later | past */
const dayGroupOf = (interview, now) => {
  const start = interview.scheduledAt;
  if (start < vnStartOfDay(now)) return 'past';
  if (start < vnStartOfDay(now, 1)) return 'today';
  if (start < vnStartOfDay(now, 2)) return 'tomorrow';
  if (start < addDays(vnStartOfWeek(now), 7)) return 'this_week';
  return 'later';
};

const presentRequestForList = (request, interview) => ({
  ...presentRescheduleRequest(request),
  interviewId: interview.id,
  candidate: candidateOf(interview.application),
  job: jobOf(interview.application),
  current: { startsAt: interview.scheduledAt, endsAt: endsAtOf(interview) },
});

/** Khối "Cần xử lý": yêu cầu đổi giờ + lịch đã qua giờ chưa ghi kết quả */
export const needsActionFor = async (employerProfileId, now = new Date()) => {
  const [requests, ended] = await Promise.all([
    repo.pendingRescheduleRequests(employerProfileId),
    repo.listEmployerInterviews({
      status: { in: OPEN_INTERVIEW_STATUSES },
      result: null,
      scheduledAt: { lt: now, gte: addDays(now, -60) },
      application: { jobPost: { employerProfileId } },
    }),
  ]);
  return {
    rescheduleRequests: requests.map((r) => presentRequestForList(r, r.interview)),
    missingResults: ended.filter((i) => endsAtOf(i) <= now).map((i) => presentForEmployer(i, now)),
  };
};

/**
 * GET /employer/interviews?view=list|week&from=&to=&jobId=&status=
 * list: mặc định từ hôm nay (giờ VN); week: mặc định tuần hiện tại (Thứ Hai → Chủ nhật).
 */
export const list = async (user, query = {}) => {
  const { profile } = await employerActor(user);
  const now = new Date();
  const view = query.view === 'week' ? 'week' : 'list';
  let from = isIsoDate(query.from) ? vnDateTime(query.from) : view === 'week' ? vnStartOfWeek(now) : vnStartOfDay(now);
  let to = isIsoDate(query.to) ? addDays(vnDateTime(query.to), 1) : view === 'week' ? addDays(from, 7) : null;
  if (to && to <= from) [from, to] = [to, from];
  const statuses = String(query.status ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => INTERVIEW_STATUSES_API.includes(s))
    .map((s) => s.toUpperCase());
  const jobIds = toIdList(query.jobId);

  const rows = await repo.listEmployerInterviews({
    scheduledAt: { gte: from, ...(to && { lt: to }) },
    ...(statuses.length && { status: { in: statuses } }),
    application: { jobPost: { employerProfileId: profile.id, ...(jobIds.length && { id: { in: jobIds } }) } },
  });
  return {
    view,
    from: vnParts(from).isoDate,
    to: to ? vnParts(addDays(to, -1)).isoDate : null,
    items: rows.map((i) => ({ ...presentForEmployer(i, now), dayGroup: dayGroupOf(i, now), day: vnParts(i.scheduledAt).isoDate })),
    needsAction: await needsActionFor(profile.id, now),
  };
};

/** GET /employer/interviews/:id */
export const detail = async (user, idParam) => {
  const { profile } = await employerActor(user);
  const interview = await loadForEmployer(profile, idParam);
  return {
    ...presentForEmployer(interview),
    rescheduleRequests: interview.rescheduleRequests.map(presentRescheduleRequest),
    applicationStatus: interview.application.status.toLowerCase(),
  };
};

/**
 * POST /employer/interviews/:id/reschedule/:requestId { action: 'accept'|'decline', slotIndex?, note? }
 * accept → lịch đổi sang khung SV chọn và thành "Đã xác nhận"; decline → giữ giờ cũ.
 */
export const respondReschedule = async (user, idParam, requestIdParam, body = {}) => {
  const ctx = await employerActor(user);
  const interview = await loadForEmployer(ctx.profile, idParam);
  const request = interview.rescheduleRequests.find((r) => r.id === toId(requestIdParam));
  if (!request) throw notFound('Không tìm thấy yêu cầu đổi giờ');
  if (!['accept', 'decline'].includes(body.action)) throw validationError({ action: 'Hành động phải là accept hoặc decline' });
  if (request.status !== 'PENDING' || interview.status !== 'RESCHEDULE_REQUESTED') {
    throw new ApiError(409, 'REQUEST_NOT_PENDING', 'Yêu cầu đổi giờ đã được xử lý', { requestStatus: request.status.toLowerCase() });
  }
  const note = trimText(body.note).slice(0, 1000) || null;
  const now = new Date();
  const outbox = createOutbox();

  let data;
  let title;
  let text;
  if (body.action === 'accept') {
    const slots = Array.isArray(request.proposedSlots) ? request.proposedSlots : [{ startsAt: request.proposedAt }];
    const index = Number(body.slotIndex ?? 0);
    const slot = Number.isInteger(index) ? slots[index] : null;
    if (!slot) throw validationError({ slotIndex: 'Khung giờ không hợp lệ' });
    const start = parseInstant(slot.startsAt) ?? new Date(slot.startsAt);
    const end = parseInstant(slot.endsAt) ?? addMinutes(start, interview.durationMinutes);
    if (start <= now) throw new ApiError(409, 'SLOT_IN_PAST', 'Khung giờ này đã qua, vui lòng chọn khung khác');
    data = {
      previousScheduledAt: interview.scheduledAt,
      previousDurationMinutes: interview.durationMinutes,
      scheduledAt: start,
      durationMinutes: Math.max(Math.round((end - start) / 60_000), HIRING_CONFIG.interviewMinMinutes),
      rescheduledAt: now,
      status: 'CONFIRMED',
      confirmedAt: now,
    };
    title = `Nhà tuyển dụng đã chấp nhận giờ bạn đề xuất`;
    text = `Lịch phỏng vấn "${interview.application.jobPost.title}" đổi sang ${formatRangeVn(start, end)}.`;
  } else {
    data = { status: interview.confirmedAt ? 'CONFIRMED' : 'SCHEDULED' };
    title = 'Nhà tuyển dụng giữ giờ phỏng vấn cũ';
    text = `Lịch phỏng vấn "${interview.application.jobPost.title}" giữ nguyên lúc ${formatRangeVn(interview.scheduledAt, endsAtOf(interview))}.${note ? ` Lời nhắn: ${note}` : ''}`;
  }

  const updated = await repo.transaction(async (tx) => {
    const settled = await tx.interviewRescheduleRequest.updateMany({
      where: { id: request.id, status: 'PENDING' },
      data: {
        status: body.action === 'accept' ? 'ACCEPTED' : 'REJECTED',
        respondedAt: now,
        responseNote: note,
        ...(body.action === 'accept' && { acceptedSlotIndex: Number(body.slotIndex ?? 0) }),
      },
    });
    if (!settled.count) throw new ApiError(409, 'REQUEST_NOT_PENDING', 'Yêu cầu đổi giờ đã được xử lý');
    await tx.interview.update({ where: { id: interview.id }, data: { ...data, version: { increment: 1 } } });
    const full = await repo.findInterview(interview.id, tx);
    await auditInterview(tx, full, full.application, 'interview.reschedule_responded', {
      from: interview.status,
      to: full.status,
      changes: [change('time', 'Thời gian', formatRangeVn(interview.scheduledAt, endsAtOf(interview)), formatRangeVn(full.scheduledAt, endsAtOf(full)))],
      metadata: { response: body.action === 'accept' ? 'Chấp nhận giờ đề xuất' : 'Giữ giờ cũ', note },
    });
    await outbox.notify(tx, {
      userId: full.application.studentProfile.userId,
      type: 'interview.updated',
      title,
      body: text,
      linkUrl: '/sinh-vien/lich-phong-van',
      email: {
        vars: {
          ...emailVars(full, full.application),
          thoiGianCu: formatRangeVn(interview.scheduledAt, endsAtOf(interview)),
          ghiChuThayDoi: body.action === 'accept' ? 'Lịch đã được xác nhận, hẹn gặp bạn!' : 'Nhà tuyển dụng giữ nguyên giờ cũ.',
        },
      },
    });
    return full;
  });
  outbox.flush();
  return { interview: presentForEmployer(updated) };
};

/**
 * POST /employer/interviews/:id/result { result: passed|failed|undecided, noShow?, resultNote? }
 * Chỉ sau giờ kết thúc. → { interview, nextStep: { action: 'send_offer'|'reject'|null, message } }
 */
export const recordResult = async (user, idParam, body = {}) => {
  const ctx = await employerActor(user);
  const interview = await loadForEmployer(ctx.profile, idParam);
  const now = new Date();
  if (interview.status === 'CANCELLED') throw notEditable(interview, 'Lịch phỏng vấn đã huỷ');
  if (endsAtOf(interview) > now) throw new ApiError(409, 'INTERVIEW_NOT_ENDED', 'Chỉ ghi kết quả sau giờ kết thúc phỏng vấn');
  const noShow = toBool(body.noShow);
  const result = noShow ? null : INTERVIEW_RESULT_TO_DB[body.result];
  if (!noShow && !result) throw validationError({ result: 'Vui lòng chọn kết quả' });
  const note = trimText(body.resultNote);
  if (note.length > HIRING_CONFIG.resultNoteMax) throw validationError({ resultNote: `Ghi chú tối đa ${HIRING_CONFIG.resultNoteMax} ký tự` });

  await repo.transaction(async (tx) => {
    await tx.interview.update({
      where: { id: interview.id },
      data: { status: noShow ? 'NO_SHOW' : 'COMPLETED', result, resultNote: note || null, resultRecordedAt: now, version: { increment: 1 } },
    });
    await tx.interviewRescheduleRequest.updateMany({
      where: { interviewId: interview.id, status: 'PENDING' },
      data: { status: 'CANCELLED', respondedAt: now },
    });
    await auditInterview(tx, interview, interview.application, 'interview.result_recorded', {
      from: interview.status,
      to: noShow ? 'NO_SHOW' : 'COMPLETED',
      metadata: { result: { PASSED: 'Đạt', FAILED: 'Không đạt', UNDECIDED: 'Chưa quyết định' }[result] },
    });
  });
  const updated = await repo.findInterview(interview.id);
  const a = await loadEmployerApplication(ctx.profile, interview.applicationId);
  const actions = employerAllowedActions(a, a.offers);
  let nextStep = { action: null, message: null };
  if (result === 'PASSED' && actions.includes('send_offer')) nextStep = { action: 'send_offer', message: 'Gửi đề nghị ngay?' };
  else if ((result === 'FAILED' || noShow) && actions.includes('reject')) nextStep = { action: 'reject', message: 'Từ chối ứng viên?' };
  return { interview: presentForEmployer(updated), nextStep };
};

// ---------------- Sinh viên ----------------

const presentForStudent = (interview, lookup, now = new Date()) => {
  const employer = employerContext(interview.application.jobPost.employerProfile, lookup);
  return {
    ...presentStudentInterview(interview, now),
    job: jobOf(interview.application),
    employer: { id: employer.id, name: employer.name, slug: employer.slug, logoUrl: employer.logoUrl, verifiedAt: employer.verifiedAt },
  };
};

const STUDENT_TABS = {
  upcoming: (i, now) => i.status !== 'CANCELLED' && !['COMPLETED', 'NO_SHOW'].includes(i.status) && endsAtOf(i) > now,
  past: (i, now) => i.status !== 'CANCELLED' && (['COMPLETED', 'NO_SHOW'].includes(i.status) || endsAtOf(i) <= now),
  cancelled: (i) => i.status === 'CANCELLED',
};

/** Danh sách lịch của SV đã trình bày (dùng cho trang lịch, chi tiết đơn, trang của tôi) */
export const studentInterviewsOf = async (studentProfileId) => {
  const [rows, lookup] = await Promise.all([repo.listStudentInterviews(studentProfileId), getCatalogLookup()]);
  const now = new Date();
  return rows.map((i) => ({ raw: i, item: presentForStudent(i, lookup, now) }));
};

/** GET /student/interviews?tab=upcoming|past|cancelled — sắp tới: gần nhất trước; đã qua / đã huỷ: mới nhất trước */
export const studentList = async (user, query = {}) => {
  const profile = await ensureStudentProfile(user.id);
  const tab = STUDENT_TABS[query.tab] ? query.tab : 'upcoming';
  const now = new Date();
  const all = await studentInterviewsOf(profile.id);
  const counts = Object.fromEntries(Object.entries(STUDENT_TABS).map(([k, fn]) => [k, all.filter((x) => fn(x.raw, now)).length]));
  const items = all.filter((x) => STUDENT_TABS[tab](x.raw, now)).map((x) => x.item);
  if (tab !== 'upcoming') items.reverse();
  return { tab, counts, items };
};

const loadForStudent = async (user, idParam) => {
  const profile = await ensureStudentProfile(user.id);
  const id = toId(idParam);
  const interview = id ? await repo.findStudentInterview(id, profile.id) : null;
  if (!interview) throw interviewNotFound();
  return { profile, interview };
};

const studentName = (interview) => interview.application.profileSnapshot?.fullName || 'Ứng viên';

/** POST /student/interviews/:id/confirm */
export const confirm = async (user, idParam) => {
  const { interview } = await loadForStudent(user, idParam);
  const lookup = await getCatalogLookup();
  if (interview.status === 'CONFIRMED') return presentForStudent(interview, lookup);
  if (!studentInterviewActions(interview).includes('confirm')) throw notEditable(interview, 'Lịch này không còn chờ xác nhận');
  const now = new Date();
  const outbox = createOutbox();
  await repo.transaction(async (tx) => {
    const { count } = await tx.interview.updateMany({
      where: { id: interview.id, status: 'SCHEDULED' },
      data: { status: 'CONFIRMED', confirmedAt: now, version: { increment: 1 } },
    });
    if (!count) throw notEditable(interview);
    await auditInterview(tx, interview, interview.application, 'interview.confirmed', { from: interview.status, to: 'CONFIRMED' });
    await outbox.notify(tx, {
      userId: interview.application.jobPost.employerProfile.userId,
      type: 'interview.confirmed',
      title: `${studentName(interview)} đã xác nhận lịch phỏng vấn`,
      body: `"${interview.application.jobPost.title}" — ${formatRangeVn(interview.scheduledAt, endsAtOf(interview))}.`,
      linkUrl: `/ntd/ung-vien/${interview.applicationId}`,
    });
  });
  outbox.flush();
  return presentForStudent(await repo.findInterview(interview.id), lookup);
};

/**
 * POST /student/interviews/:id/reschedule-request { proposedSlots: [{ startsAt, endsAt }] (1–3), message }
 * → 201 | 409 PENDING_EXISTS
 */
export const requestReschedule = async (user, idParam, body = {}) => {
  const { interview } = await loadForStudent(user, idParam);
  if (interview.rescheduleRequests.some((r) => r.status === 'PENDING')) {
    throw new ApiError(409, 'PENDING_EXISTS', 'Đã gửi đề xuất, chờ nhà tuyển dụng phản hồi');
  }
  if (!studentInterviewActions(interview).includes('request_reschedule')) throw notEditable(interview, 'Lịch này không đổi giờ được nữa');

  const now = new Date();
  const fields = {};
  const raw = Array.isArray(body.proposedSlots) ? body.proposedSlots : [];
  if (!raw.length) fields.proposedSlots = 'Chọn ít nhất 1 khung giờ';
  if (raw.length > HIRING_CONFIG.rescheduleMaxSlots) fields.proposedSlots = `Tối đa ${HIRING_CONFIG.rescheduleMaxSlots} khung giờ`;
  const slots = [];
  raw.slice(0, HIRING_CONFIG.rescheduleMaxSlots).forEach((slot, index) => {
    const start = parseInstant(slot?.startsAt);
    const end = parseInstant(slot?.endsAt) ?? (start ? addMinutes(start, interview.durationMinutes) : null);
    if (!start || !end) fields[`proposedSlots.${index}`] = 'Ngày giờ không hợp lệ';
    else if (start <= now) fields[`proposedSlots.${index}`] = 'Khung giờ phải ở tương lai';
    else if (end <= start || end - start > HIRING_CONFIG.interviewMaxMinutes * 60_000) fields[`proposedSlots.${index}`] = 'Giờ kết thúc không hợp lệ';
    else slots.push({ startsAt: start.toISOString(), endsAt: end.toISOString() });
  });
  const message = trimText(body.message);
  if (!message) fields.message = 'Vui lòng nhập lời nhắn';
  else if (message.length > HIRING_CONFIG.rescheduleMessageMax) fields.message = `Lời nhắn tối đa ${HIRING_CONFIG.rescheduleMessageMax} ký tự`;
  if (Object.keys(fields).length) throw validationError(fields);

  const outbox = createOutbox();
  await repo.transaction(async (tx) => {
    const { count } = await tx.interview.updateMany({
      where: { id: interview.id, status: { in: ['SCHEDULED', 'CONFIRMED'] } },
      data: { status: 'RESCHEDULE_REQUESTED', version: { increment: 1 } },
    });
    if (!count) throw new ApiError(409, 'PENDING_EXISTS', 'Đã gửi đề xuất, chờ nhà tuyển dụng phản hồi');
    await tx.interviewRescheduleRequest.create({
      data: { interviewId: interview.id, proposedAt: new Date(slots[0].startsAt), proposedSlots: slots, reason: message },
    });
    await auditInterview(tx, interview, interview.application, 'interview.reschedule_requested', {
      from: interview.status,
      to: 'RESCHEDULE_REQUESTED',
      metadata: { message, proposedSlots: slots.length },
    });
    await outbox.notify(tx, {
      userId: interview.application.jobPost.employerProfile.userId,
      type: 'interview.reschedule_requested',
      title: `${studentName(interview)} xin đổi giờ phỏng vấn`,
      body: `"${interview.application.jobPost.title}" — ${slots.length} khung giờ đề xuất. Lời nhắn: ${message}`,
      linkUrl: '/ntd/lich-phong-van',
      email: {
        vars: { tenNguoiNhan: interview.application.jobPost.employerProfile.companyName, noiDung: `Ứng viên ${studentName(interview)} xin đổi giờ phỏng vấn vị trí "${interview.application.jobPost.title}". Lời nhắn: ${message}` },
      },
    });
  });
  outbox.flush();
  return presentForStudent(await repo.findInterview(interview.id), await getCatalogLookup());
};

/** GET /student/interviews/:id/reschedule-suggestions — gợi ý từ lịch rảnh của bạn */
export const studentSuggestions = async (user, idParam) => {
  const { profile, interview } = await loadForStudent(user, idParam);
  const availability = await repo.studentAvailability(profile.id);
  return buildSuggestions({
    availability,
    durationMinutes: interview.durationMinutes,
    days: HIRING_CONFIG.suggestionDays,
    studentProfileId: profile.id,
  });
};
