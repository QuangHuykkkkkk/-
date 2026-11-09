import dns from 'node:dns/promises';
import tls from 'node:tls';
import nodemailer from 'nodemailer';

/**
 * Gửi email qua SMTP (Nodemailer).
 * Khi chưa cấu hình SMTP_HOST (môi trường phát triển), nội dung email được in ra console
 * để lập trình viên lấy mã OTP / liên kết đặt lại mật khẩu.
 */

/**
 * Chứng chỉ gốc tin cậy = bộ mặc định của Node + kho chứng chỉ của hệ điều hành.
 * Cần khi phần mềm diệt virus (Avast, Kaspersky…) hoặc proxy công ty kiểm tra TLS:
 * chúng ký lại kết nối bằng chứng chỉ riêng đã cài vào Windows mà Node không biết
 * → lỗi "self-signed certificate in certificate chain".
 */
const trustedCa = (() => {
  try {
    return [...tls.getCACertificates('default'), ...tls.getCACertificates('system')];
  } catch {
    return undefined; // Node cũ không có tls.getCACertificates: dùng mặc định
  }
})();

/**
 * Phân giải tên máy chủ SMTP bằng DNS của hệ điều hành (giống trình duyệt / nslookup).
 * Nodemailer mặc định gửi truy vấn DNS trực tiếp tới DNS server; trên một số máy
 * (DNS proxy 127.0.0.1 của phần mềm diệt virus, VPN…) truy vấn này bị từ chối
 * → lỗi "DNS lookup for smtp.gmail.com timed out".
 */
const resolveHost = async (host) => {
  try {
    const { address } = await dns.lookup(host, { family: 4 });
    return address;
  } catch {
    return host;
  }
};

const createTransporter = async () => {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  const port = Number(process.env.SMTP_PORT) || 587;
  return nodemailer.createTransport({
    host: await resolveHost(host),
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
    // Kết nối bằng IP nhưng vẫn kiểm tra chứng chỉ theo tên máy chủ thật
    tls: { servername: host, ca: trustedCa },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
  });
};

/** Kiểm tra cấu hình SMTP (đăng nhập thử, không gửi email). */
export const verifySmtp = async () => {
  const mailer = await createTransporter();
  if (!mailer) return { configured: false };
  await mailer.verify();
  return { configured: true };
};

const layout = (title, body) => `
  <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#1f2937">
    <h2 style="color:#1D4ED8;margin-top:0">${title}</h2>
    ${body}
    <hr style="margin-top:32px;border:none;border-top:1px solid #e5e7eb"/>
    <p style="font-size:12px;color:#6b7280">Email tự động từ Việc Làm SV. Vui lòng không trả lời email này.</p>
  </div>`;

export const sendEmail = async ({ to, subject, html, devPreview }) => {
  const mailer = await createTransporter();
  if (!mailer) {
    console.log(`📧 [Email chưa cấu hình SMTP] To: ${to} | ${subject}${devPreview ? ` | ${devPreview}` : ''}`);
    return;
  }
  await mailer.sendMail({
    // Gmail chỉ cho gửi từ chính tài khoản đăng nhập SMTP → mặc định dùng SMTP_USER
    from: process.env.MAIL_FROM || `Việc Làm SV <${process.env.SMTP_USER}>`,
    to,
    subject,
    html,
  });
};

export const sendOtpEmail = ({ to, otp, ttlMinutes }) =>
  sendEmail({
    to,
    subject: `${otp} là mã xác thực email của bạn`,
    html: layout(
      'Xác thực email',
      `<p>Mã xác thực của bạn là:</p>
       <p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:16px 0">${otp}</p>
       <p>Mã có hiệu lực trong ${ttlMinutes} phút. Không chia sẻ mã này cho bất kỳ ai.</p>`,
    ),
    devPreview: `OTP: ${otp}`,
  });

export const sendPasswordResetEmail = ({ to, link, ttlMinutes }) =>
  sendEmail({
    to,
    subject: 'Đặt lại mật khẩu',
    html: layout(
      'Đặt lại mật khẩu',
      `<p>Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu cho tài khoản này.</p>
       <p><a href="${link}" style="display:inline-block;background:#1D4ED8;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Đặt mật khẩu mới</a></p>
       <p>Liên kết có hiệu lực trong ${ttlMinutes} phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`,
    ),
    devPreview: `Link: ${link}`,
  });
