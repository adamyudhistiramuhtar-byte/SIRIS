export type DbBatchStatus = 'STAGED' | 'VALIDATED' | 'COMMITTED' | 'CANCELLED';
export type ApiBatchState = 'STAGED' | 'PREVIEW_READY' | 'COMMITTED' | 'CANCELLED' | 'INVALID';
export type ApiPreviewState = Extract<ApiBatchState, 'INVALID' | 'PREVIEW_READY'>;

export function toApiBatchState(status: DbBatchStatus): ApiBatchState {
  return status === 'VALIDATED' ? 'PREVIEW_READY' : status;
}

/**
 * PMD-01: riwayat harus memakai `preview_state` agar preview INVALID tidak
 * tampil sebagai PREVIEW_READY. Status DB tetap dipertahankan (tanpa skema baru).
 */
export function toApiHistoryState(
  status: DbBatchStatus,
  previewState: 'VALID' | 'INVALID' | null,
): ApiBatchState {
  if (status === 'VALIDATED' && previewState === 'INVALID') return 'INVALID';
  return toApiBatchState(status);
}

export function toDbBatchStatus(state: ApiBatchState): DbBatchStatus {
  return state === 'PREVIEW_READY' || state === 'INVALID' ? 'VALIDATED' : state;
}

export function isPreviewableDbStatus(status: DbBatchStatus): boolean {
  return status === 'STAGED' || status === 'VALIDATED';
}

export function toApiPreviewState(previewState: 'VALID' | 'INVALID'): ApiPreviewState {
  return previewState === 'VALID' ? 'PREVIEW_READY' : 'INVALID';
}
