import { TAX_LOOKUP } from '../../config/verification.js';

/**
 * Tra cứu thông tin người nộp thuế theo mã số thuế.
 * Nhà cung cấp mặc định: api.vietqr.io (miễn phí, dữ liệu tổng hợp từ Cục Thuế, có giới hạn số lần gọi).
 * Muốn đổi nhà cung cấp: thêm hàm vào PROVIDERS, đặt TAX_LOOKUP_PROVIDER trong .env.
 *
 * Kết quả:
 *   { found: true, name, address, status, active }  — tìm thấy
 *   { found: false }                                — MST không tồn tại
 *   { unavailable: true, reason }                   — không tra cứu được (lỗi mạng, quá giới hạn…)
 */

const cache = new Map();

const vietqr = async (taxCode) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TAX_LOOKUP.timeoutMs);
  try {
    const res = await fetch(`https://api.vietqr.io/v2/business/${encodeURIComponent(taxCode)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (res.status === 429) return { unavailable: true, reason: 'Dịch vụ tra cứu đang quá tải' };
    if (!res.ok) return { unavailable: true, reason: `Dịch vụ tra cứu lỗi (HTTP ${res.status})` };
    const body = await res.json();
    if (body.code !== '00' || !body.data) return { found: false };
    const status = body.data.status ?? null;
    return {
      found: true,
      name: body.data.name ?? null,
      address: body.data.address ?? null,
      status,
      // "NNT đang hoạt động" — các trạng thái khác: ngừng hoạt động, đã đóng MST, tạm ngừng kinh doanh…
      active: status ? /đang hoạt động/i.test(status) && !/ngừng|đóng|tạm/i.test(status) : null,
    };
  } catch (error) {
    return { unavailable: true, reason: error.name === 'AbortError' ? 'Dịch vụ tra cứu không phản hồi' : error.message };
  } finally {
    clearTimeout(timer);
  }
};

const PROVIDERS = { vietqr };

export const lookupTaxCode = async (taxCode) => {
  const provider = PROVIDERS[TAX_LOOKUP.provider];
  if (!provider) return { unavailable: true, reason: 'Chưa bật tra cứu mã số thuế' };

  const cached = cache.get(taxCode);
  if (cached && cached.expiresAt > Date.now()) return cached.result;

  const result = await provider(taxCode);
  // Chỉ lưu đệm kết quả chắc chắn, không lưu lỗi tạm thời
  if (!result.unavailable) {
    cache.set(taxCode, { result, expiresAt: Date.now() + TAX_LOOKUP.cacheHours * 3600 * 1000 });
  }
  return result;
};
