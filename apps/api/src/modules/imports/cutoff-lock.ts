import type { Pool, PoolClient } from 'pg';
import { AppError } from '../../errors/app-error.js';
import type { ImportKind } from './staging-contract.js';

export interface LockedBatch {
  batchId: string;
  kind: ImportKind;
  warehouseId: string;
  mode: 'UJI';
  cutoffId: string;
}

function unverified(message: string): AppError {
  return new AppError(422, 'CUTOFF_UNVERIFIED', message);
}

export async function assertLockedCutoff(client: PoolClient, batch: LockedBatch): Promise<void> {
  if (!['STOCK', 'COUNT'].includes(batch.kind)) return;
  if (!batch.cutoffId) throw unverified('Batch STOCK/COUNT tidak memiliki cutoff UJI.');
  const result = await client.query<{ id: string; warehouse_id: string; mode: string; status: string }>(
    `SELECT id::text AS id, warehouse_id::text AS warehouse_id, mode, status
     FROM cutoff_contexts
     WHERE id = $1
     FOR SHARE`,
    [batch.cutoffId],
  );
  const cutoff = result.rows[0];
  if (!cutoff) throw unverified('Cutoff UJI tidak ditemukan.');
  if (cutoff.warehouse_id !== batch.warehouseId) throw unverified('Cutoff UJI tidak sesuai warehouse batch.');
  if (cutoff.mode !== 'UJI') throw unverified('Cutoff UJI tidak sesuai mode batch.');
  if (cutoff.status !== 'SIMULATED') throw unverified('Cutoff UJI harus berstatus SIMULATED (D-02).');
}

export async function withLockedCutoff<T>(
  pool: Pool,
  batch: LockedBatch,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await assertLockedCutoff(client, batch);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
