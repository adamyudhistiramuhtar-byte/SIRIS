import { describe, expect, it } from 'vitest';
import { assessRecovery, type RecoverySnapshot } from '../modules/imports/recovery.js';

const base: RecoverySnapshot = {
  batchId: '11111111-1111-4111-8111-111111111111',
  kind: 'EXPECTED', warehouseId: '22222222-2222-4222-8222-222222222222',
  status: 'VALIDATED', previewState: 'VALID', previewExpiresAt: '2026-01-01T00:00:00.000Z',
  sourceHash: 'a'.repeat(64), idempotencyKey: '33333333-3333-4333-8333-333333333333',
  unresolvedMutation: false,
};
const now = new Date('2026-12-13T00:00:00.000Z');

describe('assessRecovery', () => {
  it('menandai UNKNOWN tanpa mengizinkan mutasi otomatis', () => {
    const result = assessRecovery({ ...base, unresolvedMutation: true }, now);
    expect(result).toMatchObject({ outcome: 'UNKNOWN', retry_mutation: false, allowed_actions: ['QUERY_STATUS'] });
  });

  it('membedakan EXPIRED, INVALID, CANCELLED, dan CHANGED', () => {
    expect(assessRecovery(base, now)).toMatchObject({ outcome: 'EXPIRED', allowed_actions: ['REVALIDATE'], retry_mutation: true });
    expect(assessRecovery({ ...base, previewState: 'INVALID' }, now).outcome).toBe('INVALID');
    expect(assessRecovery({ ...base, status: 'CANCELLED' }, now).outcome).toBe('CANCELLED');
    expect(assessRecovery(base, now, 'b'.repeat(64)).outcome).toBe('CHANGED');
  });

  it('mempertahankan UUID batch dan idempotency key asli', () => {
    const result = assessRecovery({ ...base, status: 'COMMITTED' }, now);
    expect(result.stable_batch_uuid).toBe(base.batchId);
    expect(result.idempotency_key).toBe(base.idempotencyKey);
    expect(result.retry_mutation).toBe(false);
  });
});
