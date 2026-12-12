import type { PoolClient } from 'pg';
import { computeValidationFingerprint, createImportValidationService, type ImportValidationResult, type ReferenceLookupContext, type NormalizedRowsByKind, type ValidationMetadata } from '../import-validation/index.js';
import { AppError, ConflictError, NotFoundError } from '../../errors/app-error.js';
import { readUjiReferenceSnapshot, referenceSnapshotHash, normalizedContractForAdapter } from './postgres-reference-snapshot.js';
import { PostgresImportStagingRepository, type PersistedBatch, type StoredValidationRow } from './import-staging.repository.js';
import { createStagedValidationBridge } from './validation-bridge.js';
import type { StageActor, StageMetadata, StageResult } from './staging-contract.js';
import { appendAuditEvent } from '../../audit/audit.repository.js';
import { isPreviewableDbStatus, toApiPreviewState } from './batch-status.js';

export const UJI_VALIDATION_VERSION = 'srs34-business-validator@b3253627b6ac63d80b18485f7d4167bd10cd3f99';

/** PostgreSQL serialization/deadlock codes yang muncul saat transaksi bersaing. */
function isTransactionConflict(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('code' in error)) return false;
  const code = String((error as { code: unknown }).code);
  return code === '40001' || code === '40P01';
}

export interface PersistedPreview {
  batch_id: string;
  kind: PersistedBatch['kind'];
  warehouse_id: string;
  mode: 'UJI';
  source_hash: string;
  source_adapter_version: string;
  cutoff_id: string | null;
  status: 'VALID' | 'INVALID';
  state: 'INVALID' | 'PREVIEW_READY';
  status_contract_status: 'PROPOSED';
  row_count: number;
  error_count: number;
  warning_count: number;
  issues: ImportValidationResult['issues'];
  normalized_rows: Array<{ row_number: number; component: string; normalized: Record<string, unknown> }>;
  fingerprint: string;
  fingerprint_status: 'PROPOSED';
  validation_version: string;
  reference_snapshot_hash: string;
  reference_revision: null;
  reference_revision_status: 'SOURCE REQUIRED';
  audit_event_status: 'RECORDED' | 'SOURCE REQUIRED';
  commit_enabled: boolean;
  preview_expires_at: string;
}

function batchContext(batch: PersistedBatch): StageResult {
  return {
    batch_id: batch.batch_id,
    kind: batch.kind,
    warehouse_id: batch.warehouse_id,
    mode: 'UJI',
    status: 'STAGED',
    contract_version: batch.contract_version,
    source_adapter_version: batch.source_adapter_version,
    source_hash: batch.source_hash,
    row_count: batch.row_count,
    correlation_id: batch.batch_id,
  };
}

function normalizedRows(rows: readonly StoredValidationRow[]) {
  return rows.map((row) => ({ row_number: row.row_number, component: row.component, normalized: row.normalized }));
}

function validationRows(rows: readonly StoredValidationRow[]) {
  return rows.map((row) => ({ rowNumber: row.row_number, component: row.component, normalized: row.normalized }));
}

function snapshotContext(batch: PersistedBatch): ReferenceLookupContext {
  return {
    batchId: batch.batch_id,
    kind: batch.kind,
    warehouseId: batch.warehouse_id,
    mode: 'UJI',
  };
}

function response(batch: PersistedBatch, result: ImportValidationResult, rows: readonly StoredValidationRow[], referenceHash: string, auditEventStatus: PersistedPreview['audit_event_status']): PersistedPreview {
  return {
    batch_id: batch.batch_id,
    kind: batch.kind,
    warehouse_id: batch.warehouse_id,
    mode: 'UJI',
    source_hash: batch.source_hash,
    source_adapter_version: batch.source_adapter_version,
    cutoff_id: (batch.metadata as StageMetadata).cutoff_id ?? null,
    status: result.status,
    state: toApiPreviewState(result.status),
    status_contract_status: result.statusContractStatus,
    row_count: result.rowCount,
    error_count: result.errorCount,
    warning_count: result.warningCount,
    issues: result.issues,
    normalized_rows: normalizedRows(rows),
    fingerprint: result.fingerprint,
    fingerprint_status: result.fingerprintStatus,
    validation_version: result.validationVersion,
    reference_snapshot_hash: referenceHash,
    reference_revision: null,
    reference_revision_status: 'SOURCE REQUIRED',
    audit_event_status: auditEventStatus,
    commit_enabled: result.status === 'VALID',
    preview_expires_at: batch.preview_expires_at ?? new Date(Date.now()).toISOString(),
  };
}

export class PostgresImportPreviewService {
  constructor(private readonly previewTtlSeconds: number) {}

  async validate(client: PoolClient, actor: StageActor, batchId: string, correlationId: string): Promise<PersistedPreview> {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    try {
      const batch = await PostgresImportStagingRepository.findOwnedBatch(client, batchId, actor, true);
      if (!batch) throw new NotFoundError('Batch UJI tidak ditemukan.');
      await PostgresImportStagingRepository.assertTransactionalAuthorization(
        client,
        actor.actor_id,
        batch.warehouse_id,
      );
      if (batch.mode !== 'UJI') {
        throw new AppError(422, 'MODE_NOT_ENABLED', 'Mode ACTUAL tidak diizinkan.');
      }
      if (!isPreviewableDbStatus(batch.status) || !batch.source_hash || !batch.source_adapter_version || !batch.contract_version) {
        throw new ConflictError('State batch tidak dapat divalidasi.', 'BATCH_STATE_INVALID');
      }
      const rows = await PostgresImportStagingRepository.readRows(client, batch.batch_id);
      if (rows.length !== batch.row_count || rows.some((row) => !row.normalized || !row.raw)) {
        throw new ConflictError('Data staging batch tidak lengkap.', 'STAGING_INCOMPLETE');
      }
      const mappedContract = normalizedContractForAdapter(batch.kind, batch.source_adapter_version);
      if (!mappedContract || mappedContract !== batch.contract_version) {
        throw new AppError(422, 'SOURCE_REQUIRED', 'Mapping versi adapter ke kontrak normalized belum tersedia.');
      }
      if (!Number.isSafeInteger(this.previewTtlSeconds) || this.previewTtlSeconds <= 0) {
        throw new AppError(503, 'PREVIEW_EXPIRY_NOT_CONFIGURED', 'Masa berlaku preview UJI belum dikonfigurasi.');
      }

      let snapshot;
      try {
        snapshot = await readUjiReferenceSnapshot(client, snapshotContext(batch));
      } catch {
        throw new AppError(503, 'REFERENCE_SOURCE_UNAVAILABLE', 'Sumber referensi UJI tidak tersedia.');
      }
      const referenceHash = referenceSnapshotHash(snapshot);
      const inputMetadata = batch.metadata as StageMetadata;
      const bridge = createStagedValidationBridge<ImportValidationResult>({
        resolveContract: { resolve: normalizedContractForAdapter },
        validate: async (input) => createImportValidationService({
          repository: { readReferenceSnapshot: async () => snapshot },
        }).validate({
          batchId: input.batchId,
          kind: input.kind,
          warehouseId: input.warehouseId,
          mode: input.mode,
          contractVersion: input.contractVersion,
          sourceHash: input.sourceHash,
          metadata: input.metadata as ValidationMetadata,
          rows: input.rows.map((row) => ({
            ...row,
            normalized: row.normalized as unknown as NormalizedRowsByKind[typeof input.kind],
          })) as Array<{ rowNumber: number; component: string; normalized: NormalizedRowsByKind[typeof input.kind] }>,
          validationVersion: input.validationVersion,
          referenceSnapshot: snapshot,
        }),
      });
      const result = await bridge.validate({
        batch: batchContext(batch),
        sourceAdapterVersion: batch.source_adapter_version,
        metadata: { ...inputMetadata, contract_version: batch.contract_version },
        rows: rows.map((row) => ({ row_number: row.row_number, component: row.component, normalized: row.normalized })),
        validationVersion: UJI_VALIDATION_VERSION,
      }).then((value) => value.validation);

      await client.query('DELETE FROM validation_issues WHERE batch_id = $1', [batch.batch_id]);
      for (const [ordinal, issue] of result.issues.entries()) {
        const linked = rows.find((row) => row.component === issue.component && row.row_number === issue.rowNumber);
        await client.query(
          `INSERT INTO validation_issues
            (id,batch_id,staging_row_id,severity,code,field_name,message,issue_key,issue_payload,ordinal)
           VALUES (uuid_generate_v4(),$1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)`,
          [batch.batch_id, linked?.id ?? null, issue.severity, issue.code, issue.field ?? null,
            issue.message, issue.id, JSON.stringify(issue), ordinal],
        );
      }
      for (const row of rows) {
        const invalid = result.issues.some((issue) => issue.severity === 'ERROR' && issue.affectedRowNumbers.includes(row.row_number) && issue.component === row.component);
        await client.query('UPDATE staging_rows SET validation_status = $2 WHERE id = $1', [row.id, invalid ? 'INVALID' : 'VALID']);
      }
      const databaseClock = await client.query<{ now: Date }>('SELECT CURRENT_TIMESTAMP AS now');
      const expiresAt = new Date(databaseClock.rows[0]!.now.getTime() + this.previewTtlSeconds * 1000).toISOString();
      const updated = await client.query(
        `UPDATE import_batches
          SET status='VALIDATED', preview_state=$2, preview_fingerprint=$3, preview_expires_at=$4,
              reference_snapshot_hash=$5, validation_version=$6, validated_at=CURRENT_TIMESTAMP,
              updated_at=CURRENT_TIMESTAMP
          WHERE id=$1 AND created_by=$7 AND status IN ('STAGED','VALIDATED')`,
        [batch.batch_id, result.status, result.fingerprint, expiresAt, referenceHash,
          result.validationVersion, actor.actor_id],
      );
      if (updated.rowCount !== 1) throw new ConflictError('State batch berubah selama validasi.', 'BATCH_STATE_CHANGED');
      await appendAuditEvent(client, {
        actorId: actor.actor_id,
        warehouseId: batch.warehouse_id,
        mode: 'UJI',
        batchId: batch.batch_id,
        action: 'import.validate',
        outcome: 'SUCCESS',
        correlationId,
        contextSafe: {
          kind: batch.kind,
          row_count: result.rowCount,
          error_count: result.errorCount,
          warning_count: result.warningCount,
          validation_version: result.validationVersion,
          fingerprint: result.fingerprint,
        },
      });
      await client.query('COMMIT');
      return response({ ...batch, preview_state: result.status, preview_fingerprint: result.fingerprint, preview_expires_at: expiresAt, reference_snapshot_hash: referenceHash, validation_version: result.validationVersion }, result, rows, referenceHash, 'RECORDED');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      if (isTransactionConflict(error)) {
        throw new ConflictError('State batch berubah selama validasi.', 'BATCH_STATE_CHANGED');
      }
      throw error;
    }
  }

  async getPreview(client: PoolClient, actor: StageActor, batchId: string): Promise<PersistedPreview> {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    try {
      const batch = await PostgresImportStagingRepository.findOwnedBatch(client, batchId, actor);
      if (!batch) throw new NotFoundError('Preview UJI tidak ditemukan.');
      if (batch.mode !== 'UJI') {
        throw new AppError(422, 'MODE_NOT_ENABLED', 'Mode ACTUAL tidak diizinkan.');
      }
      if (!batch.preview_fingerprint || !batch.preview_state || !batch.preview_expires_at || !batch.reference_snapshot_hash || !batch.validation_version) {
        throw new NotFoundError('Preview UJI belum tersedia.');
      }
      const expiration = await client.query<{ expired: boolean }>(
        'SELECT $1::timestamptz <= CURRENT_TIMESTAMP AS expired', [batch.preview_expires_at],
      );
      if (expiration.rows[0]?.expired) {
        throw new AppError(410, 'PREVIEW_EXPIRED', 'Preview UJI telah kedaluwarsa.');
      }
      if (!isPreviewableDbStatus(batch.status)) throw new ConflictError('State batch tidak lagi dapat ditampilkan sebagai preview.', 'BATCH_STATE_INVALID');
      const rows = await PostgresImportStagingRepository.readRows(client, batch.batch_id);
      const snapshot = await readUjiReferenceSnapshot(client, snapshotContext(batch)).catch(() => {
        throw new AppError(503, 'REFERENCE_SOURCE_UNAVAILABLE', 'Sumber referensi UJI tidak tersedia.');
      });
      const currentReferenceHash = referenceSnapshotHash(snapshot);
      const metadata = { ...(batch.metadata as Record<string, unknown>), contract_version: batch.contract_version };
      const currentFingerprint = computeValidationFingerprint({
        batchId: batch.batch_id,
        kind: batch.kind,
        warehouseId: batch.warehouse_id,
        mode: 'UJI',
        cutoffId: batch.cutoff_id,
        contractVersion: batch.contract_version,
        sourceHash: batch.source_hash,
        validationVersion: batch.validation_version,
        metadata,
        rows: validationRows(rows),
        referenceSnapshot: snapshot,
      });
      if (currentReferenceHash !== batch.reference_snapshot_hash || currentFingerprint !== batch.preview_fingerprint) {
        throw new ConflictError('Data staging atau snapshot referensi berubah; preview perlu divalidasi ulang.', 'PREVIEW_STALE');
      }
      const issueRows = await client.query<{ issue_payload: ImportValidationResult['issues'][number]; ordinal: number }>(
        'SELECT issue_payload, ordinal FROM validation_issues WHERE batch_id = $1 AND issue_payload IS NOT NULL ORDER BY ordinal',
        [batch.batch_id],
      );
      const issues = issueRows.rows.map((row) => row.issue_payload);
      const auditEvent = await client.query<{ recorded: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM audit_events
           WHERE batch_id=$1 AND action IN ('import.validate','IMPORT_VALIDATED') AND outcome='SUCCESS'
         ) AS recorded`, [batch.batch_id],
      );
      const errorCount = issues.filter((issue) => issue.severity === 'ERROR').length;
      const warningCount = issues.filter((issue) => issue.severity === 'WARNING').length;
      const result: ImportValidationResult = {
        status: batch.preview_state,
        statusContractStatus: 'PROPOSED',
        errorCount,
        warningCount,
        rowCount: rows.length,
        issues,
        validationVersion: batch.validation_version,
        issueIdentityStatus: 'PROPOSED',
        fingerprint: batch.preview_fingerprint,
        fingerprintStatus: 'PROPOSED',
        batchContext: {
          batchId: batch.batch_id,
          kind: batch.kind,
          warehouseId: batch.warehouse_id,
          mode: 'UJI',
          cutoffId: batch.cutoff_id,
          contractVersion: batch.contract_version,
          sourceHash: batch.source_hash,
          referenceSnapshotVersion: snapshot.version,
        },
      };
      await client.query('COMMIT');
      return response(batch, result, rows, batch.reference_snapshot_hash, auditEvent.rows[0]?.recorded ? 'RECORDED' : 'SOURCE REQUIRED');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      if (isTransactionConflict(error)) {
        throw new ConflictError('State batch berubah saat preview dibaca.', 'BATCH_STATE_CHANGED');
      }
      throw error;
    }
  }
}
