import { randomUUID, createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { StageActor, StageMetadata, StageResult, NormalizedSourceRow } from './staging-contract.js';
import { StageError } from './staging-contract.js';

export interface PersistedBatch extends StageResult {
  actor_id: string;
  source_reference: string;
  source_timezone: string | null;
  cutoff_id: string | null;
  metadata: Record<string, unknown>;
  preview_state: 'VALID' | 'INVALID' | null;
  preview_fingerprint: string | null;
  preview_expires_at: string | null;
  reference_snapshot_hash: string | null;
  validation_version: string | null;
  created_at: string;
}

export interface StoredValidationRow {
  id: string;
  row_number: number;
  component: string;
  raw: Record<string, unknown>;
  normalized: Record<string, unknown>;
}

export function sourceHash(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export class PostgresImportStagingRepository {
  constructor(private readonly pool: Pool) {}

  async createBatch(input: {
    actor: StageActor;
    metadata: StageMetadata;
    rows: readonly NormalizedSourceRow[];
    fileName: string;
    fileSize: number;
    sourceAdapterVersion: string;
    sourceMetadata: Record<string, unknown>;
    sourceHash: string;
    correlationId: string;
  }): Promise<StageResult> {
    const client = await this.pool.connect();
    const batchId = randomUUID();
    let commitStarted = false;
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO import_batches
          (id, warehouse_id, kind, mode, status, file_name, file_size_bytes, row_count, created_by,
           source_hash, contract_version, source_adapter_version, source_reference, source_timezone,
           cutoff_id, metadata, source_metadata)
         VALUES ($1,$2,$3,'UJI','STAGED',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15::jsonb)`,
        [batchId, input.metadata.warehouse_id, input.metadata.kind, input.fileName,
          input.fileSize, input.rows.length, input.actor.actor_id, input.sourceHash,
          input.metadata.contract_version, input.sourceAdapterVersion, input.metadata.source_reference,
          input.metadata.source_timezone ?? null, input.metadata.cutoff_id ?? null,
          JSON.stringify(input.metadata), JSON.stringify(input.sourceMetadata)],
      );
      for (const row of input.rows) {
        await client.query(
          `INSERT INTO staging_rows (batch_id,row_number,raw_payload,validation_status,component,normalized_payload)
           VALUES ($1,$2,$3::jsonb,'PENDING',$4,$5::jsonb)`,
          [batchId, row.row_number, JSON.stringify(row.raw), row.component, JSON.stringify(row.normalized)],
        );
      }
      commitStarted = true;
      await client.query('COMMIT');
    } catch {
      await client.query('ROLLBACK').catch(() => undefined);
      throw new StageError(commitStarted ? 'OUTCOME_UNKNOWN' : 'STAGING_FAILED', input.correlationId, batchId);
    } finally {
      client.release();
    }
    return {
      batch_id: batchId,
      kind: input.metadata.kind,
      warehouse_id: input.metadata.warehouse_id,
      mode: 'UJI',
      status: 'STAGED',
      contract_version: input.metadata.contract_version,
      source_adapter_version: input.sourceAdapterVersion,
      source_hash: input.sourceHash,
      row_count: input.rows.length,
      correlation_id: input.correlationId,
    };
  }

  async withClient<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try { return await work(client); } finally { client.release(); }
  }

  static async findOwnedBatch(client: PoolClient, batchId: string, actor: StageActor, lock = false): Promise<PersistedBatch | null> {
    const result = await client.query(
      `SELECT id::text AS batch_id, kind, warehouse_id::text, mode, status,
              contract_version, source_adapter_version, source_hash, row_count,
              created_by::text AS actor_id, source_reference, source_timezone, cutoff_id::text,
              metadata, preview_state, preview_fingerprint, preview_expires_at,
              reference_snapshot_hash, validation_version, created_at
       FROM import_batches
       WHERE id = $1 AND created_by = $2 AND warehouse_id = ANY($3::uuid[])
       ${lock ? 'FOR UPDATE' : ''}`,
      [batchId, actor.actor_id, actor.warehouse_ids],
    );
    return result.rows[0] ?? null;
  }

  static async readRows(client: PoolClient, batchId: string): Promise<StoredValidationRow[]> {
    const result = await client.query(
      `SELECT id::text, row_number, component, raw_payload AS raw, normalized_payload AS normalized
       FROM staging_rows WHERE batch_id = $1 ORDER BY component, row_number`, [batchId],
    );
    return result.rows;
  }
}
