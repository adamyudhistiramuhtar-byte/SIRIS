/**
 * Menjaga tujuan pengalihan pasca-login tetap berada di dalam aplikasi.
 *
 * Batas:
 * - Hanya menerima path absolut internal yang diawali satu `/`.
 * - Menolak URL absolut/skema, protocol-relative (`//`), backslash, karakter
 *   kontrol, dan upaya traversal agar `redirect` dari query tidak dapat
 *   membawa pengguna keluar aplikasi (open redirect).
 * - Nilai tidak sah selalu dikembalikan ke beranda.
 */
const FORBIDDEN_TRAVERSAL = /(?:^|\/)\.{1,2}(?:\/|$)/;

function hasForbiddenCharacter(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f || character === '\\') return true;
  }
  return false;
}

export function safeInternalRedirect(value: unknown, fallback = '/'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback;
  if (hasForbiddenCharacter(trimmed)) return fallback;
  if (FORBIDDEN_TRAVERSAL.test(trimmed)) return fallback;
  return trimmed;
}
