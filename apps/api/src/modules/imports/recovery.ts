import type { Pool, PoolClient } from 'pg';
import type { StageActor } from './staging-contract.js';
import { PostgresImportStagingRepository } from './import-staging.repository.js';

export type RecoveryOutcome =
  | 'INVALID' | 'EXPIRED' | 'CHANGED' | 'CANCELLED' | 'UNKNOWN'
  | 'VALID' | 'STAGED' | 'COMMITTED';

export interface RecoverySnapshot {
  batchId: string;
  kind: string;
  warehouseId: string;
  status: string;
  previewState: string | null;
  previewExpiresAt: string | Date | null;
  sourceHash: string;
  idempotencyKey: string | null;
  unresolvedMutation: boolean;
}

export interface RecoveryAssessment {
  outcome: RecoveryOutcome;
  batch_id: string;
  stable_batch_uuid: string;
  source_hash: string;
  idempotency_key: string | null;
  allowed_actions: readonly string[];
  retry_mutation: boolean;
  reason: string;
}

/**
 * Abstraksi transport: satu-satunya jalan keluar/modul yang boleh mengakses
 * state batch dan menjalankan validasi ulang. Implementasi production memakai
 * PostgreSQL; tidak ada penyimpanan memori dan tidak ada role dari header.
 */
export interface RecoveryTransport {
  readBatch(actor: StageActor, batchId: string): Promise<RecoverySnapshot | null>;
  revalidate(actor: StageActor, batchId: string, correlationId: string): Promise<unknown>;
}

export function createPostgresRecoveryTransport(
  getPool: () => Pool,
  revalidate: (client: PoolClient, actor: StageActor, batchId: string, correlationId: string) => Promise<unknown>,
): RecoveryTransport {
  return {
    async readBatch(actor, batchId) {
      return getPool().connect().then(async (client) => {
        try {
          const batch = await PostgresImportStagingRepository.findOwnedBatch(client, batchId, actor);
          if (!batch) return null;
          const idem = await client.query<{ idempotency_key: string; status: string; response_payload: Record<string, unknown> | null }>(
            `SELECT idempotency_key, status, response_payload FROM idempotency_records
             WHERE actor_id=$1 AND action_type='import.stage' ORDER BY created_at DESC`,
            [actor.actor_id],
          );
          const unresolvedMutation = idem.rows.some((row) =>
            row.status === 'IN_PROGRESS' && row.response_payload?.batch_id === batchId);
          const matching = idem.rows.find((row) => row.response_payload?.batch_id === batchId);
          return {
            batchId: batch.batch_id,
            kind: batch.kind,
            warehouseId: batch.warehouse_id,
            status: batch.status,
            previewState: batch.preview_state,
            previewExpiresAt: batch.preview_expires_at,
            sourceHash: batch.source_hash,
            idempotencyKey: matching?.idempotency_key ?? null,
            unresolvedMutation,
          };
        } finally { client.release(); }
      });
    },
    async revalidate(actor, batchId, correlationId) {
      const pool = getPool();
      return new PostgresImportStagingRepository(pool).withClient((client) => revalidate(client, actor, batchId, correlationId));
    },
  };
}

export function assessRecovery(
  snapshot: RecoverySnapshot,
  now: Date,
  expectedSourceHash?: string,
): RecoveryAssessment {
  const base = {
    batch_id: snapshot.batchId,
    stable_batch_uuid: snapshot.batchId,
    source_hash: snapshot.sourceHash,
    idempotency_key: snapshot.idempotencyKey,
  };
  if (snapshot.unresolvedMutation) {
    return { ...base, outcome: 'UNKNOWN', allowed_actions: ['QUERY_STATUS'], retry_mutation: false,
      reason: 'Mutasi sebelumnya belum dapat dipastikan; jangan mengulang operasi sampai status(batch) dipastikan.' };
  }
  if (expectedSourceHash && expectedSourceHash !== snapshot.sourceHash) {
    return { ...base, outcome: 'CHANGED', allowed_actions: ['NEW_UPLOAD'], retry_mutation: false,
      reason: 'Hash sumber berubah; batch lama tidak dapat dipulihkan dengan sumber baru.' };
  }
  if (snapshot.status === 'CANCELLED') {
    return { ...base, outcome: 'CANCELLED', allowed_actions: ['NEW_UPLOAD'], retry_mutation: false,
      reason: 'Batch dibatalkan secara eksplisit; buat batch baru bila diperlukan.' };
  }
  if (snapshot.status === 'COMMITTED') {
    return { ...base, outcome: 'COMMITTED', allowed_actions: [], retry_mutation: false,
      reason: 'Batch sudah committed; tidak ada pemulihan yang diperlukan.' };
  }
  if (snapshot.previewState === 'INVALID') {
    return { ...base, outcome: 'INVALID', allowed_actions: ['NEW_UPLOAD'], retry_mutation: false,
      reason: 'Validasi menghasilkan error; perbaiki sumber lalu unggah batch baru.' };
  }
  if (snapshot.previewState === 'VALID' && snapshot.previewExpiresAt && new Date(snapshot.previewExpiresAt).getTime() <= now.getTime()) {
    return { ...base, outcome: 'EXPIRED', allowed_actions: ['REVALIDATE'], retry_mutation: true,
      reason: 'Preview kedaluwarsa; validasi ulang dapat dilakukan dengan idempotency key yang sama.' };
  }
  if (snapshot.status === 'STAGED' && !snapshot.previewState) {
    return { ...base, outcome: 'STAGED', allowed_actions: ['VALIDATE'], retry_mutation: false,
      reason: 'Batch masih staged; jalankan validasi normal.' };
  }
  return { ...base, outcome: 'VALID', allowed_actions: [], retry_mutation: false,
    reason: 'Batch dalam keadaan valid; tidak ada pemulihan yang diperlukan.' };
}
