/**
 * Nhận diện trình duyệt / thiết bị từ User-Agent và che bớt IP, email khi hiển thị.
 */

const firstMatch = (ua, rules) => rules.find(([regex]) => regex.test(ua))?.[1] ?? null;

const BROWSERS = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser/, 'Samsung Internet'],
  [/coc_coc_browser/i, 'Cốc Cốc'],
  [/Firefox\/|FxiOS/, 'Firefox'],
  [/Chrome\/|CriOS/, 'Chrome'],
  [/Safari\//, 'Safari'],
];
const SYSTEMS = [
  [/iPhone|iPad|iPod/, 'iOS'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

/** → { device: 'mobile'|'tablet'|'desktop'|'unknown', browser, os, label: 'Chrome trên Windows' } */
export const parseUserAgent = (userAgent) => {
  const ua = String(userAgent ?? '');
  const browser = firstMatch(ua, BROWSERS);
  const os = firstMatch(ua, SYSTEMS);
  let device = os ? 'desktop' : 'unknown';
  if (/iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) device = 'tablet';
  else if (/Mobile|iPhone|Android/.test(ua)) device = 'mobile';
  return { device, browser, os, label: [browser, os].filter(Boolean).join(' trên ') || 'Thiết bị không xác định' };
};

/** '113.161.72.10' → '113.161.*.*'; IPv6 → giữ 2 nhóm đầu */
export const maskIp = (ip) => {
  if (!ip) return null;
  const v4 = String(ip).match(/(\d+)\.(\d+)\.\d+\.\d+$/);
  if (v4) return `${v4[1]}.${v4[2]}.*.*`;
  if (ip === '::1') return 'localhost';
  return `${String(ip).split(':').filter(Boolean).slice(0, 2).join(':')}:*`;
};

/** 'nguyenvana@gmail.com' → 'ng*******@gmail.com' */
export const maskEmail = (email) => {
  const [name, domain] = String(email ?? '').split('@');
  if (!domain) return '';
  return `${name.slice(0, 2)}${'*'.repeat(Math.max(name.length - 2, 3))}@${domain}`;
};
