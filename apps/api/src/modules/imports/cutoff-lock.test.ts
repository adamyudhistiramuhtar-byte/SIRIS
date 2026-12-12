import { describe, expect, it } from 'vitest';
import { withLockedCutoff, type LockedBatch } from './cutoff-lock.js';

const batch: LockedBatch = {
  batchId: '00000000-0000-4000-8000-000000000001',
  kind: 'STOCK',
  warehouseId: '10000000-0000-4000-8000-000000000001',
  mode: 'UJI',
  cutoffId: '20000000-0000-4000-8000-000000000001',
};

function createPool(rows: Array<Record<string, string>>) {
  const queries: string[] = [];
  const client = {
    query: async (sql: string) => {
      queries.push(sql);
      if (sql.includes('FROM cutoff_contexts')) return { rows, rowCount: rows.length };
      return { rows: [], rowCount: 0 };
    },
    release: () => undefined,
  };
  return { pool: { connect: async () => client } as never, queries, client };
}

function validRow(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    id: batch.cutoffId,
    warehouse_id: batch.warehouseId,
    mode: 'UJI',
    status: 'SIMULATED',
    ...overrides,
  };
}

describe('Cutoff locking STOCK/COUNT (DOC-08, D-02)', () => {
  it('mengunci cutoff dengan FOR SHARE dan mengambil row pada transaksi', async () => {
    const { pool, queries } = createPool([validRow()]);
    const value = await withLockedCutoff(pool, batch, async () => 'selesai');
    expect(value).toBe('selesai');
    expect(queries).toContain('BEGIN');
    expect(queries.some((sql) => sql.includes('FROM cutoff_contexts') && sql.includes('FOR SHARE'))).toBe(true);
    expect(queries).toContain('COMMIT');
  });

  it('menolak cutoff yang tidak ditemukan dan melakukan rollback', async () => {
    const { pool, queries } = createPool([]);
    await expect(withLockedCutoff(pool, batch, async () => 'tidak')).rejects.toMatchObject({
      code: 'CUTOFF_UNVERIFIED',
      statusCode: 422,
    });
    expect(queries).toContain('ROLLBACK');
    expect(queries).not.toContain('COMMIT');
  });

  it('menolak cutoff yang salah warehouse, mode, atau status', async () => {
    for (const row of [
      validRow({ warehouse_id: '30000000-0000-4000-8000-000000000001' }),
      validRow({ mode: 'ACTUAL' }),
      validRow({ status: 'VERIFIED' }),
    ]) {
      const { pool } = createPool([row]);
      await expect(withLockedCutoff(pool, batch, async () => 'tidak')).rejects.toMatchObject({
        code: 'CUTOFF_UNVERIFIED',
      });
    }
  });

  it('mendeteksi perubahan cutoff selama siklus hidup batch', async () => {
    const { pool, queries } = createPool([validRow()]);
    await withLockedCutoff(pool, batch, async () => 'selesai');
    const changed = createPool([validRow({ status: 'VERIFIED' })]);
    await expect(withLockedCutoff(changed.pool, batch, async () => 'tidak')).rejects.toMatchObject({
      code: 'CUTOFF_UNVERIFIED',
    });
    expect(queries.filter((sql) => sql.includes('FOR SHARE'))).toHaveLength(1);
  });

  it('memberikan client transaksi yang sama kepada writer domain', async () => {
    const { pool, client } = createPool([validRow()]);
    let writerClient: unknown = null;
    await withLockedCutoff(pool, batch, async (tx) => {
      writerClient = tx;
      return 'selesai';
    });
    expect(writerClient).toBe(client);
  });

  it('tidak memanggil writer saat cutoff tidak valid', async () => {
    const { pool, queries } = createPool([validRow({ status: 'VERIFIED' })]);
    let writerCalls = 0;
    await expect(withLockedCutoff(pool, batch, async () => {
      writerCalls += 1;
      return 'tidak';
    })).rejects.toMatchObject({ code: 'CUTOFF_UNVERIFIED' });
    expect(writerCalls).toBe(0);
    expect(queries).toContain('ROLLBACK');
    expect(queries).not.toContain('COMMIT');
  });

  it('menggulung transaksi ketika writer domain gagal', async () => {
    const { pool, queries } = createPool([validRow()]);
    await expect(withLockedCutoff(pool, batch, async () => {
      throw new Error('writer gagal');
    })).rejects.toThrow('writer gagal');
    expect(queries).toContain('ROLLBACK');
    expect(queries).not.toContain('COMMIT');
  });

  it('tidak memerlukan cutoff untuk kind selain STOCK/COUNT', async () => {
    const { pool, queries } = createPool([]);
    await withLockedCutoff(pool, { ...batch, kind: 'EXPECTED' }, async () => 'selesai');
    expect(queries.some((sql) => sql.includes('FROM cutoff_contexts'))).toBe(false);
  });
});
