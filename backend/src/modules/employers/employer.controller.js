import { fileOf } from '../../middlewares/upload.middleware.js';
import * as employerService from './employer.service.js';

const ok = (res, status, message, data) => res.status(status).json({ success: true, message, data });

export const getProfile = async (req, res) => {
  ok(res, 200, 'Lấy hồ sơ đơn vị thành công', await employerService.getProfile(req.user.id));
};

export const updateProfile = async (req, res) => {
  const data = await employerService.updateProfile(req.user.id, req.body);
  const message = data.verificationReset
    ? 'Đã lưu. Đơn vị cần được xác minh lại vì bạn đã đổi tên, loại hình hoặc mã số thuế.'
    : 'Đã lưu hồ sơ đơn vị';
  ok(res, 200, message, data);
};

export const getVerification = async (req, res) => {
  ok(res, 200, 'Lấy trạng thái xác minh thành công', await employerService.getVerification(req.user.id));
};

export const startLiveness = async (req, res) => {
  ok(res, 201, 'Bắt đầu phiên quét khuôn mặt', await employerService.startLiveness(req.user.id));
};

export const checkImage = async (req, res) => {
  const data = await employerService.checkImage(req.user.id, req.body.kind, fileOf(req, 'file'));
  ok(res, 200, data.ok ? 'Ảnh đạt yêu cầu' : 'Ảnh chưa đạt yêu cầu', data);
};

export const faceCheck = async (req, res) => {
  const data = await employerService.faceCheck(req.user.id, req.body.livenessToken, {
    idFront: fileOf(req, 'idFront'),
    selfies: req.files?.selfies ?? [],
  });
  const message = data.status === 'match' ? 'Khuôn mặt khớp với CCCD' : 'Khuôn mặt khớp một phần — quản trị viên sẽ xem kỹ';
  ok(res, 200, message, data);
};

export const submitVerification = async (req, res) => {
  const files = {
    businessLicense: fileOf(req, 'businessLicense'),
    idFront: fileOf(req, 'idFront'),
    idBack: fileOf(req, 'idBack'),
    workplacePhoto: fileOf(req, 'workplacePhoto'),
    selfies: req.files?.selfies ?? [],
  };
  const data = await employerService.submitVerification(req.user.id, req.body, files);
  ok(res, 201, 'Đã gửi hồ sơ xác minh. Chúng tôi sẽ duyệt trong 1–2 ngày làm việc.', data);
};
