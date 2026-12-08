import { describe, expect, it, vi } from 'vitest';
import { normalizedContractForAdapter, readUjiReferenceSnapshot, referenceSnapshotHash } from './postgres-reference-snapshot.js';

function fakeClient(referenceCodes: string[]) {
  return {
    query: vi.fn(async (sql: string) => {
      if (sql.includes('FROM materials')) return { rows: referenceCodes.map((code) => ({ code })) };
      if (sql.includes('FROM suppliers')) return { rows: [{ code: 'UJI-SUP-01' }] };
      if (sql.includes('FROM cutoff_contexts')) return { rows: [{ id: 'cutoff-uji', status: 'OPEN' }] };
      throw new Error('Unexpected reference query');
    }),
  } as never;
}

describe('PostgreSQL UJI reference snapshot boundary', () => {
  it('hashes source rows deterministically without deriving a revision from timestamps', async () => {
    const scope = { batchId: 'batch-uji', kind: 'EXPECTED' as const, warehouseId: 'wh-uji', mode: 'UJI' as const };
    const first = await readUjiReferenceSnapshot(fakeClient(['UJI-MAT-01']), scope);
    const repeat = await readUjiReferenceSnapshot(fakeClient(['UJI-MAT-01']), scope);
    const changed = await readUjiReferenceSnapshot(fakeClient(['UJI-MAT-01', 'UJI-MAT-02']), scope);

    expect(first.version).toMatch(/^[0-9a-f]{64}$/);
    expect(first.version).toBe(repeat.version);
    expect(referenceSnapshotHash(first)).toBe(referenceSnapshotHash(repeat));
    expect(first.version).not.toBe(changed.version);
    expect(first.expected).toEqual([]);
    expect(first.commitments).toEqual([]);
    expect(first.cutoffs[0]?.status).toBe('UNVERIFIED');
    expect(first.materials[0]?.uom).toBe('');
  });

  it('requires an explicit adapter to normalized contract mapping', () => {
    expect(normalizedContractForAdapter('EXPECTED', 'uji-fixture/proposed-0.1')).toBe('proposed-0.1');
    expect(normalizedContractForAdapter('EXPECTED', 'fixture/latest')).toBeUndefined();
  });
});
