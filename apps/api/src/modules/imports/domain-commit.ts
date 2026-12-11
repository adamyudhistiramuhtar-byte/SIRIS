import type { Pool, PoolClient } from 'pg';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../../errors/app-error.js';
import { AUDIT_REASON_CODES, recordAuditEvent, type AuditReasonCode } from '../../audit/audit.repository.js';
import { assertLockedCutoff } from './cutoff-lock.js';
import {
  PostgresImportStagingRepository,
  type PersistedBatch,
} from './import-staging.repository.js';
import type { ImportKind, StageActor } from './staging-contract.js';

export interface DomainCommitInput {
  actor: StageActor;
  batchId: string;
  previewFingerprint: string;
  correlationId: string;
  idempotencyKey: string;
  acknowledgeWarnings?: boolean;
}

export interface DomainCommitContext {
  batch: PersistedBatch;
  actor: StageActor;
  correlationId: string;
  idempotencyKey: string;
}

export interface DomainCommitWriter {
  readonly kind: ImportKind;
  readonly source: string;
  write(client: PoolClient, context: DomainCommitContext): Promise<void>;
}

function sourceRequiredWriter(kind: ImportKind, source: string): DomainCommitWriter {
  return {
    kind,
    source,
    async write() {
      throw new AppError(
        422,
        'SOURCE_REQUIRED',
        `Domain writer ${kind} tidak diaktifkan; kontrak target belum disetujui (${source}).`,
      );
    },
  };
}

export const DOMAIN_COMMIT_WRITERS: Readonly<Record<ImportKind, DomainCommitWriter>> = {
  EXPECTED: sourceRequiredWriter('EXPECTED', '07_DATABASE_DESIGN.md:315-336'),
  COMMITMENT: sourceRequiredWriter('COMMITMENT', '07_DATABASE_DESIGN.md:338-356'),
  RECEIVING: sourceRequiredWriter('RECEIVING', '07_DATABASE_DESIGN.md:358-377'),
  STOCK: sourceRequiredWriter('STOCK', '07_DATABASE_DESIGN.md:400-451'),
  COUNT: sourceRequiredWriter('COUNT', '07_DATABASE_DESIGN.md:453-487'),
};

function auditReasonForCommitError(error: unknown): AuditReasonCode | null {
  if (error instanceof ForbiddenError || error instanceof NotFoundError) return 'ACCESS_DENIED';
  const code = error instanceof AppError ? error.code : null;
  if (code === 'BATCH_STATE_INVALID' || code === 'BATCH_STATE_CHANGED' || code === 'STAGING_INCOMPLETE') {
    return 'STATE_CONFLICT';
  }
  return code && (AUDIT_REASON_CODES as readonly string[]).includes(code)
    ? (code as AuditReasonCode)
    : null;
}

export async function commitDomainBatch(
  pool: Pool,
  input: DomainCommitInput,
  writers: Readonly<Record<ImportKind, DomainCommitWriter>> = DOMAIN_COMMIT_WRITERS,
): Promise<void> {
  const client = await pool.connect();
  let auditWarehouseId = input.actor.warehouse_ids[0] ?? '';
  let auditKind = '';
  try {
    await client.query('BEGIN');
    const batch = await PostgresImportStagingRepository.findOwnedBatch(client, input.batchId, input.actor, true);
    if (!batch) throw new NotFoundError('Batch UJI tidak ditemukan.');
    auditWarehouseId = batch.warehouse_id;
    auditKind = batch.kind;
    await PostgresImportStagingRepository.assertTransactionalAuthorization(
      client, input.actor.actor_id, batch.warehouse_id,
    );
    if (batch.mode !== 'UJI') throw new AppError(422, 'MODE_NOT_ENABLED', 'Mode ACTUAL tidak diizinkan.');
    if (batch.status !== 'VALIDATED') {
      throw new ConflictError('Batch tidak berada pada state PREVIEW_READY.', 'BATCH_STATE_INVALID');
    }
    if (batch.preview_state === null || batch.preview_state === 'INVALID') {
      throw new ConflictError('Preview UJI tidak berstatus VALID.', 'BATCH_STATE_INVALID');
    }
    if (!batch.preview_expires_at) {
      throw new AppError(410, 'PREVIEW_EXPIRED', 'Preview UJI telah kedaluwarsa.');
    }
    const expiration = await client.query<{ expired: boolean }>(
      'SELECT $1::timestamptz <= CURRENT_TIMESTAMP AS expired', [batch.preview_expires_at],
    );
    if (expiration.rows[0]?.expired) {
      throw new AppError(410, 'PREVIEW_EXPIRED', 'Preview UJI telah kedaluwarsa.');
    }
    if (batch.preview_fingerprint !== input.previewFingerprint) {
      throw new ConflictError('Preview berubah sejak validasi terakhir.', 'PREVIEW_CHANGED');
    }
    const warnings = await client.query<{ has_warnings: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM validation_issues WHERE batch_id=$1 AND severity='WARNING') AS has_warnings",
      [batch.batch_id],
    );
    if (warnings.rows[0]?.has_warnings && !input.acknowledgeWarnings) {
      throw new ConflictError('Peringatan preview belum diakui.', 'WARNING_ACKNOWLEDGEMENT_OPEN');
    }
    if (['STOCK', 'COUNT'].includes(batch.kind)) {
      await assertLockedCutoff(client, {
        batchId: batch.batch_id,
        kind: batch.kind,
        warehouseId: batch.warehouse_id,
        mode: 'UJI',
        cutoffId: batch.cutoff_id ?? '',
      });
    }
    const writer = writers[batch.kind];
    if (!writer) throw new AppError(422, 'SOURCE_REQUIRED', `Domain writer ${batch.kind} tidak tersedia.`);
    await writer.write(client, {
      batch,
      actor: input.actor,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
    });
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    const securityDenial = error instanceof ForbiddenError || error instanceof NotFoundError;
    await recordAuditEvent(pool, {
      actorId: input.actor.actor_id,
      warehouseId: auditWarehouseId,
      mode: 'UJI',
      batchId: securityDenial ? null : input.batchId,
      action: 'import.commit',
      outcome: securityDenial ? 'DENIED' : 'FAILURE',
      correlationId: input.correlationId,
      reasonCode: auditReasonForCommitError(error),
      contextSafe: {
        kind: auditKind,
        failure_code: error instanceof AppError ? error.code : 'TRANSACTION_FAILED',
      },
    }).catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
