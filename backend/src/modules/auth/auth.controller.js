import * as authService from './auth.service.js';

export const register = async (req, res) => {
  const data = await authService.register(req.body);
  res.status(201).json({ success: true, message: 'Đăng ký thành công', data });
};

export const login = async (req, res) => {
  const data = await authService.login(req.body);
  res.json({ success: true, message: 'Đăng nhập thành công', data });
};

export const me = async (req, res) => {
  const data = await authService.getMe(req.user.id);
  res.json({ success: true, message: 'Lấy thông tin thành công', data });
};
