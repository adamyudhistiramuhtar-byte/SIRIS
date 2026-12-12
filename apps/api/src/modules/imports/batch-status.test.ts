import { describe, expect, it } from 'vitest';
import { isPreviewableDbStatus, toApiBatchState, toApiHistoryState, toApiPreviewState, toDbBatchStatus } from './batch-status.js';

describe('API-04 pemetaan status batch (PM-004)', () => {
  it('memetakan status legacy DB ke state domain/API', () => {
    expect(toApiBatchState('VALIDATED')).toBe('PREVIEW_READY');
    expect(toApiBatchState('STAGED')).toBe('STAGED');
    expect(toApiBatchState('COMMITTED')).toBe('COMMITTED');
    expect(toApiBatchState('CANCELLED')).toBe('CANCELLED');
  });

  it('memetakan state domain/API kembali ke status legacy DB', () => {
    expect(toDbBatchStatus('PREVIEW_READY')).toBe('VALIDATED');
    expect(toDbBatchStatus('INVALID')).toBe('VALIDATED');
    expect(toDbBatchStatus('COMMITTED')).toBe('COMMITTED');
  });

  it('menurunkan INVALID dari preview_state pada riwayat (PMD-01)', () => {
    expect(toApiHistoryState('VALIDATED', 'INVALID')).toBe('INVALID');
    expect(toApiHistoryState('VALIDATED', 'VALID')).toBe('PREVIEW_READY');
    expect(toApiHistoryState('VALIDATED', null)).toBe('PREVIEW_READY');
    expect(toApiHistoryState('STAGED', null)).toBe('STAGED');
    expect(toApiHistoryState('COMMITTED', 'INVALID')).toBe('COMMITTED');
    expect(toApiHistoryState('CANCELLED', 'INVALID')).toBe('CANCELLED');
  });

  it('memetakan hasil validasi ke state preview', () => {
    expect(toApiPreviewState('VALID')).toBe('PREVIEW_READY');
    expect(toApiPreviewState('INVALID')).toBe('INVALID');
  });

  it('mengizinkan validasi ulang hanya dari state yang dapat divalidasi', () => {
    expect(isPreviewableDbStatus('STAGED')).toBe(true);
    expect(isPreviewableDbStatus('VALIDATED')).toBe(true);
    expect(isPreviewableDbStatus('COMMITTED')).toBe(false);
    expect(isPreviewableDbStatus('CANCELLED')).toBe(false);
  });
});
