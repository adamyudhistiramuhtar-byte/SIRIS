/**
 * Aturan murni SRS-52: keputusan idempotency, guard state batch, dan batas expiry.
 * Status: PROPOSED.
 *
 * State memakai domain migrasi 001 (`import_batches.status`): STAGED, VALIDATED,
 * COMMITTED, CANCELLED. Daftar state final C58-03 masih OPEN (komentar Jira SRS-52
 * nomor 10198 butir 3); state yang tidak dikenal ditolak (fail-closed).
 */
import { ImportCommitError } from './commit-errors.js';

export type IdempotencyDecision<R> =
  | { kind: 'EXECUTE' }
  | { kind: 'REPLAY'; response: R }
  | { kind: 'CONFLICT' };

export interface ExistingIdempotency<R> {
  request_hash: string;
  response: R;
}

/** Tabel keputusan: tidak ada record → EXECUTE; hash sama → REPLAY; hash beda → CONFLICT. */
export function decideIdempotency<R>(existing: ExistingIdempotency<R> | null, requestHash: string): IdempotencyDecision<R> {
  if (existing === null) return { kind: 'EXECUTE' };
  return existing.request_hash === requestHash ? { kind: 'REPLAY', response: existing.response } : { kind: 'CONFLICT' };
}

export type BatchState = 'STAGED' | 'VALIDATED' | 'COMMITTED' | 'CANCELLED';
export const TERMINAL_BATCH_STATES: readonly BatchState[] = Object.freeze(['COMMITTED', 'CANCELLED']);

/**
 * Commit hanya dari VALIDATED (setara PREVIEW_READY DOC-08 sebelum C58-03 diputuskan).
 * VALIDATED dengan preview_state 'INVALID' tampil INVALID di API (#77 batch-status.ts) dan
 * ditolak STATE_CONFLICT. Hanya nilai 'INVALID' yang ditolak; null/tidak ada tidak ditolak
 * di sini (keputusan PM 11 Des) karena kolom belum dibaca adapter lokal.
 */
export function assertCanCommit(state: string, previewState?: string | null): void {
  if (state !== 'VALIDATED') throw new ImportCommitError('STATE_CONFLICT');
  if (previewState === 'INVALID') throw new ImportCommitError('STATE_CONFLICT');
}

/**
 * Pembatalan hanya sebelum terminal (DOC-08: STAGED/…/PREVIEW_READY → CANCELLED).
 * Pembatalan ulang oleh pemilik pada batch CANCELLED ditangani CancelService sebagai
 * replay (200, keputusan PM 11 Des) sebelum guard ini dipanggil.
 */
export function assertCanCancel(state: string): void {
  if (state !== 'STAGED' && state !== 'VALIDATED') throw new ImportCommitError('STATE_CONFLICT');
}

/** DOC-08: jam server >= expires_at berarti kedaluwarsa. Tanggal tidak valid dianggap kedaluwarsa. */
export function isPreviewExpired(now: Date, expiresAt: Date): boolean {
  const nowMs = now.getTime();
  const expiresMs = expiresAt.getTime();
  if (Number.isNaN(nowMs) || Number.isNaN(expiresMs)) return true;
  return nowMs >= expiresMs;
}

/** Retensi record idempotency belum diputuskan (butir 3); nilainya wajib diberikan pemanggil. */
export function assertRetentionMs(value: number): void {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error('INVALID_IDEMPOTENCY_RETENTION');
}

/**
 * Bukan pemilik → NOT_FOUND (404, batch disembunyikan; cancel: dikonfirmasi Adam 11 Des; commit:
 * menunggu konfirmasi Adam); role/gudang/assignment tidak cocok → FORBIDDEN (403, dikonfirmasi
 * Adam 11 Des). Nilai lain ditolak (fail-closed).
 */
export function assertAuthorized(decision: string): void {
  if (decision === 'ALLOWED') return;
  throw new ImportCommitError(decision === 'NOT_OWNER' ? 'NOT_FOUND' : 'FORBIDDEN');
}
