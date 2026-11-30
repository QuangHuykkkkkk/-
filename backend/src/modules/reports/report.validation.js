import { REPORT_CONFIG, REPORT_RESOLUTIONS } from '../../config/reports.js';
import { assertValid, toId, toIdList } from '../../utils/http.js';
import { trimText } from '../../utils/text.js';

/** Kiểm tra body POST /reports */
export const parseReportInput = (body = {}) => {
  const fields = {};
  const targetType = body.targetType;
  const jobPostId = toId(body.jobPostId);
  const employerId = toId(body.employerId);
  if (!['job_post', 'employer'].includes(targetType)) fields.targetType = 'Đối tượng báo cáo không hợp lệ';
  else if (targetType === 'job_post' && !jobPostId) fields.jobPostId = 'Thiếu tin tuyển dụng';
  else if (targetType === 'employer' && !employerId) fields.employerId = 'Thiếu nhà tuyển dụng';

  const reasonId = toId(body.reasonId);
  if (!reasonId) fields.reasonId = 'Vui lòng chọn lý do';

  const description = trimText(body.description);
  if (description.length < REPORT_CONFIG.descriptionMin) {
    fields.description = `Vui lòng mô tả ít nhất ${REPORT_CONFIG.descriptionMin} ký tự`;
  } else if (description.length > REPORT_CONFIG.descriptionMax) {
    fields.description = `Mô tả tối đa ${REPORT_CONFIG.descriptionMax} ký tự`;
  }

  const raw = body.evidenceFileIds ?? [];
  const evidenceFileIds = Array.isArray(raw) ? toIdList(raw) : [];
  if (!Array.isArray(raw) || evidenceFileIds.length !== raw.length) fields.evidenceFileIds = 'Danh sách tệp không hợp lệ';
  else if (evidenceFileIds.length > REPORT_CONFIG.maxEvidence) fields.evidenceFileIds = `Tối đa ${REPORT_CONFIG.maxEvidence} tệp`;

  assertValid(fields);
  return { targetType, jobPostId, employerId, reasonId, description, evidenceFileIds };
};

/** Ghi chú nội bộ của Admin */
export const parseNote = (value) => {
  const note = trimText(value);
  const fields = {};
  if (!note) fields.note = 'Vui lòng nhập ghi chú';
  else if (note.length > REPORT_CONFIG.noteMax) fields.note = `Ghi chú tối đa ${REPORT_CONFIG.noteMax} ký tự`;
  assertValid(fields);
  return note;
};

/** Kiểm tra body POST /admin/reports/:id/resolve (trừ dữ liệu khoá tài khoản) */
export const parseResolveInput = (body = {}) => {
  const fields = {};
  const config = Object.hasOwn(REPORT_RESOLUTIONS, body.resolution ?? '') ? REPORT_RESOLUTIONS[body.resolution] : null;
  if (!config) fields.resolution = 'Vui lòng chọn kết luận';
  const note = trimText(body.note);
  if (!note) fields.note = 'Vui lòng nhập ghi chú nội bộ';
  else if (note.length > REPORT_CONFIG.noteMax) fields.note = `Ghi chú tối đa ${REPORT_CONFIG.noteMax} ký tự`;
  const message = trimText(body.warningMessage);
  if (message.length > REPORT_CONFIG.messageMax) fields.warningMessage = `Nội dung tối đa ${REPORT_CONFIG.messageMax} ký tự`;
  assertValid(fields);
  return { key: body.resolution, config, note, message, relatedIds: toIdList(body.applyToRelatedIds ?? []) };
};
