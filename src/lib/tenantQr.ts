import crypto from "crypto";

function getQrSecret(): string {
  return (
    process.env.JWT_SECRET ||
    "ndahome-internal-management-super-secret-key-2026"
  );
}

/**
 * Tạo token chữ ký HMAC-SHA256 gắn chặt với phòng và hợp đồng đã nhận phòng.
 * Chỉ Chủ trọ / Admin mới thấy token này để tạo mã QR cho đúng phòng đó.
 */
export function signTenantQrToken(roomId: string, contractId: string): string {
  const payload = `${roomId}:${contractId}`;
  return crypto
    .createHmac("sha256", getQrSecret())
    .update(payload)
    .digest("hex")
    .slice(0, 32);
}

export function verifyTenantQrToken(
  token: string,
  roomId: string,
  contractId: string
): boolean {
  if (!token || !roomId || !contractId) return false;
  const expected = signTenantQrToken(roomId, contractId);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function normalizePhoneDigits(phone?: string | null): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("84") && digits.length >= 11) {
    return "0" + digits.slice(2);
  }
  return digits;
}
