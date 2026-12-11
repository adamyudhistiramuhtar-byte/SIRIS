/**
 * Adapter PostgreSQL untuk port SRS-52 (Fase B). Status: PROPOSED.
 *
 * Basis: kandidat stacked `bbc66f2` (qa/staging-integrasi) yang memuat migrasi 001–008,
 * audit append-only (#22/#50) dan staging (#27/#52). Idempotency memerlukan migrasi
 * PROPOSED `database/migrations/proposed/012_import_commit_idempotency.sql`.
 *
 * Yang sengaja BELUM ada di file ini (fail-closed, lihat KONTRAK_SCHEMA_012 §6–§7):
 * - PreviewReader nyata: #54 belum menyimpan preview (C58-03 OPEN).
 * - ReferenceRevisionReader nyata: sumber reference revision belum disetujui (10215 butir 7).
 * - DomainCommitWriter: per kind, dibuat oleh pemilik schema domain (COUNT = SRS-27/010).
 * Untuk dua port pertama disediakan reader yang selalu menolak dengan SOURCE_REQUIRED.
 *
 * Tidak ada pesan driver yang dicetak atau dibungkus sebagai `cause`.
 */
import type pg from 'pg';
import { createAuditRecord, systemClock, type AuditInput, type Clock as AuditClock } from '../audit/audit-event.js';
import { appendAuditEvent } from '../audit/audit.repository.js';
import type { AuditService } from '../audit/audit.service.js';
import { lockStageScope } from '../imports/staging.repository.js';
import { StageError, type StageActor, type StageMetadata } from '../imports/staging-contract.js';
import { ImportCommitError } from './commit-errors.js';
import {
  IdempotencyKeyTakenError,
  UnitOfWorkOutcomeUnknownError,
  UnitOfWorkUnavailableError,
  type BatchStore,
  type Clock,
  type CommitActor,
  type CommitAuditEvent,
  type CommitAuditWriter,
  type AuthorizationDecision,
  type CommitAuthorizer,
  type CommitResult,
  type CutoffLock,
  type DomainCommitWriter,
  type IdempotencyScope,
  type IdempotencyStore,
  type ImportKind,
  type LockedBatch,
  type NewIdempotencyRecord,
  type PreviewReader,
  type ReferenceRevisionReader,
  type SafeCommitLogger,
  type StoredIdempotency,
  type UnitOfWork,
} from './commit-ports.js';
import type { CommitDependencies, MutationDependencies } from './commit.service.js';
import type { ImportOperation } from './request-hash.js';

/** Client transaksi: selalu PoolClient yang sudah BEGIN, tidak pernah Pool. */
export type PgTx = pg.PoolClient;

/**
 * COMMIT dijawab ROLLBACK oleh server: transaksi pasti tidak tersimpan. Bukan
 * ImportCommitError, sehingga service memetakannya ke TRANSACTION_FAILED dan menulis
 * audit FAILURE di koneksi baru.
 */
export class TransactionRolledBackError extends Error {
  constructor() {
    super('TRANSACTION_ROLLED_BACK');
    this.name = 'TransactionRolledBackError';
  }
}

const KINDS: readonly ImportKind[] = ['EXPECTED', 'COMMITMENT', 'RECEIVING', 'STOCK', 'COUNT'];
const STAGE_ROLES: readonly StageActor['role'][] = ['PURCHASING', 'WAREHOUSE', 'PRODUCTION', 'MANAGEMENT'];
/**
 * Nama constraint/index unique yang boleh dipetakan ke IdempotencyKeyTakenError:
 * - idempotency_records_idempotency_key_key: UNIQUE global 001 (rantai lokal);
 * - uq_srs52_idempotency_scope: partial unique index proposed/012 PR #71;
 * - uq_idempotency_actor_action_key: rantai kanonik #77 migrasi 010 (menghapus UNIQUE 001);
 * - idx_idempotency_actor_action_key_partial: rantai #77 proposed/013.
 * Nama lama dipertahankan agar adapter tetap benar pada kedua rantai.
 */
export const IDEMPOTENCY_UNIQUE_CONSTRAINTS: ReadonlySet<string> = new Set([
  'idempotency_records_idempotency_key_key',
  'uq_srs52_idempotency_scope',
  'uq_idempotency_actor_action_key',
  'idx_idempotency_actor_action_key_partial',
]);

function sqlState(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}

function constraintName(error: unknown): string | undefined {
  const name = (error as { constraint?: unknown } | null)?.constraint;
  return typeof name === 'string' ? name : undefined;
}

/**
 * BEGIN READ COMMITTED → work → COMMIT.
 *
 * READ COMMITTED disengaja: setelah `SELECT … FOR UPDATE` pada batch menunggu transaksi
 * lain, statement berikutnya (pembacaan idempotency) melihat record yang baru ter-commit,
 * sehingga request kedua dengan key/body sama menjadi replay. Pada REPEATABLE READ
 * snapshot diambil sebelum menunggu dan replay tidak terlihat.
 */
export class PgUnitOfWork implements UnitOfWork<PgTx> {
  constructor(private readonly pool: Pick<pg.Pool, 'connect'>) {}

  async transaction<T>(work: (tx: PgTx) => Promise<T>): Promise<T> {
    let client: pg.PoolClient;
    try {
      client = await this.pool.connect();
    } catch {
      // Belum ada BEGIN: pasti tidak ada yang tersimpan. Pesan driver tidak dibawa.
      throw new UnitOfWorkUnavailableError();
    }
    let discard = false;
    try {
      let result: T;
      try {
        await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
        result = await work(client);
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch {
          discard = true;
        }
        throw error;
      }

      let outcome: { command?: unknown };
      try {
        outcome = await client.query('COMMIT');
      } catch {
        // COMMIT terkirim tetapi hasilnya tidak diketahui: bukan bukti rollback.
        discard = true;
        throw new UnitOfWorkOutcomeUnknownError();
      }
      // PostgreSQL menjawab COMMIT pada transaksi yang sudah aborted (misalnya error SQL
      // ditelan di dalam work) dengan tag ROLLBACK tanpa error. Itu rollback pasti,
      // bukan sukses dan bukan outcome unknown.
      if (outcome.command !== 'COMMIT') throw new TransactionRolledBackError();
      return result;
    } finally {
      client.release(discard);
    }
  }
}

function toLockedBatch(row: Record<string, unknown>): LockedBatch {
  const kind = row.kind as ImportKind;
  const mode = row.mode;
  if (!KINDS.includes(kind) || (mode !== 'UJI' && mode !== 'ACTUAL') || typeof row.state !== 'string') {
    throw new Error('IMPORT_BATCH_SHAPE_INVALID');
  }
  return {
    id: String(row.id),
    kind,
    warehouse_id: String(row.warehouse_id),
    mode,
    state: row.state,
    created_by: row.created_by === null ? null : String(row.created_by),
    cutoff_id: row.cutoff_id === null || row.cutoff_id === undefined ? null : String(row.cutoff_id),
  };
}

export class PgBatchStore implements BatchStore<PgTx> {
  async lockForUpdate(tx: PgTx, batchId: string): Promise<LockedBatch | null> {
    const result = await tx.query(
      `SELECT id, kind, warehouse_id, mode, status AS state, created_by, cutoff_id
         FROM import_batches WHERE id = $1 FOR UPDATE`,
      [batchId],
    );
    return result.rowCount === 1 ? toLockedBatch(result.rows[0]) : null;
  }

  async markCommitted(tx: PgTx, batchId: string, at: Date): Promise<void> {
    await this.transition(tx, batchId, ['VALIDATED'], 'COMMITTED', at);
  }

  async markCancelled(tx: PgTx, batchId: string, at: Date): Promise<void> {
    await this.transition(tx, batchId, ['STAGED', 'VALIDATED'], 'CANCELLED', at);
  }

  /** Guard ganda di SQL: batch sudah dikunci, tetapi state tetap diperiksa saat UPDATE. */
  private async transition(tx: PgTx, batchId: string, from: string[], to: string, at: Date): Promise<void> {
    const result = await tx.query(
      `UPDATE import_batches SET status = $2, updated_at = $3
        WHERE id = $1 AND status = ANY($4::text[])`,
      [batchId, to, at, from],
    );
    if (result.rowCount !== 1) throw new ImportCommitError('STATE_CONFLICT');
  }
}

/**
 * Otorisasi ulang di dalam transaksi memakai `lockStageScope` kandidat #27 (role per kind,
 * user aktif, assignment gudang aktif, FOR SHARE). Ditambah syarat pemilik batch,
 * sejalan dengan `readOwnedStaging` untuk SRS-51.
 *
 * Pemilik diperiksa lebih dulu: bukan pemilik → NOT_OWNER (404; cancel: dikonfirmasi Adam 11 Des;
 * commit: menunggu konfirmasi Adam), sehingga keberadaan batch orang lain tidak terungkap
 * lewat 403. Role/gudang/assignment yang tidak cocok → SCOPE_DENIED (403, dikonfirmasi Adam 11 Des).
 */
export class PgCommitAuthorizer implements CommitAuthorizer<PgTx> {
  async authorize(tx: PgTx, actor: CommitActor, batch: LockedBatch, _operation: ImportOperation): Promise<AuthorizationDecision> {
    if (batch.created_by === null || batch.created_by !== actor.actor_id) return 'NOT_OWNER';
    if (!STAGE_ROLES.includes(actor.role as StageActor['role'])) return 'SCOPE_DENIED';
    const stageActor: StageActor = {
      actor_id: actor.actor_id,
      role: actor.role as StageActor['role'],
      warehouse_ids: actor.warehouse_ids,
    };
    try {
      // cutoff_id tidak dikirim di sini: cutoff dikunci terpisah oleh PgCutoffLock pada commit
      // agar semua kegagalan cutoff menjadi CUTOFF_UNVERIFIED (meniru #77), bukan 403.
      await lockStageScope(tx, stageActor, { kind: batch.kind, warehouse_id: batch.warehouse_id, mode: batch.mode } as StageMetadata);
      return 'ALLOWED';
    } catch (error) {
      if (error instanceof StageError && error.code === 'ACCESS_DENIED') return 'SCOPE_DENIED';
      // Pertahanan berlapis: jangan biarkan StageError cutoff bocor sebagai TRANSACTION_FAILED.
      if (error instanceof StageError && error.code === 'CUTOFF_UNVERIFIED') throw new ImportCommitError('CUTOFF_UNVERIFIED');
      throw error;
    }
  }
}

/**
 * Meniru `assertLockedCutoff` PR #77 (cutoff-lock.ts): kunci cutoff FOR SHARE, lalu cutoff
 * tidak ditemukan, beda gudang, beda mode/bukan UJI, atau status bukan SIMULATED →
 * CUTOFF_UNVERIFIED (HTTP 422, dikonfirmasi Adam 11 Des sebagai validation response). Berbeda dari #77: batch
 * tanpa cutoff_id dilewati (keputusan PM 11 Des), sedangkan #77 menolak STOCK/COUNT tanpa cutoff.
 */
export class PgCutoffLock implements CutoffLock<PgTx> {
  async assertLocked(tx: PgTx, batch: LockedBatch): Promise<void> {
    if (batch.cutoff_id === null) return;
    const result = await tx.query(
      `SELECT warehouse_id, mode, status FROM cutoff_contexts WHERE id = $1 FOR SHARE`,
      [batch.cutoff_id],
    );
    const row = result.rowCount === 1 ? result.rows[0] : null;
    if (
      row === null || String(row.warehouse_id) !== batch.warehouse_id ||
      row.mode !== 'UJI' || row.mode !== batch.mode || row.status !== 'SIMULATED'
    ) {
      throw new ImportCommitError('CUTOFF_UNVERIFIED');
    }
  }
}

const COMMIT_RESULT_KEYS = ['batch_id', 'committed_count', 'state'] as const;

/**
 * Validasi fail-closed respons tersimpan sebelum dipakai sebagai replay. Payload harus tepat
 * berbentuk CommitResult (DOC-09, additionalProperties: false) dan `batch_id`-nya harus sama
 * dengan kolom `batch_id` record. Record yang tidak konsisten tidak pernah dikembalikan.
 */
export function toCommitResult(value: unknown, recordBatchId: string): CommitResult {
  const payload = value as Record<string, unknown> | null;
  if (
    typeof payload !== 'object' || payload === null || Array.isArray(payload) ||
    Object.keys(payload).sort().join(',') !== COMMIT_RESULT_KEYS.join(',') ||
    typeof payload.batch_id !== 'string' || payload.batch_id !== recordBatchId || payload.state !== 'COMMITTED' ||
    !Number.isSafeInteger(payload.committed_count) || (payload.committed_count as number) < 0
  ) {
    throw new Error('IDEMPOTENCY_RECORD_INVALID');
  }
  return { batch_id: payload.batch_id, state: 'COMMITTED', committed_count: payload.committed_count as number };
}

/** Memerlukan migrasi PROPOSED 012. */
export class PgIdempotencyStore implements IdempotencyStore<PgTx> {
  async find(tx: PgTx, scope: IdempotencyScope): Promise<StoredIdempotency | null> {
    const result = await tx.query(
      `SELECT request_hash, batch_id, response_payload
         FROM idempotency_records
        WHERE actor_id = $1 AND action_type = $2 AND idempotency_key = $3`,
      [scope.actor_id, scope.operation, scope.idempotency_key],
    );
    if (result.rowCount === 0) return null;
    const row = result.rows[0];
    if (typeof row.request_hash !== 'string' || typeof row.batch_id !== 'string') {
      throw new Error('IDEMPOTENCY_RECORD_INVALID');
    }
    return { request_hash: row.request_hash, batch_id: row.batch_id, response: toCommitResult(row.response_payload, row.batch_id) };
  }

  async insertSucceeded(tx: PgTx, record: NewIdempotencyRecord): Promise<void> {
    // Jangan pernah menyimpan record yang nanti ditolak saat dibaca.
    toCommitResult(record.response, record.batch_id);
    try {
      await tx.query(
        `INSERT INTO idempotency_records
           (idempotency_key, actor_id, action_type, status, response_payload, expires_at, request_hash, batch_id)
         VALUES ($1, $2, $3, 'SUCCEEDED', $4::jsonb, $5, $6, $7)`,
        [record.idempotency_key, record.actor_id, record.operation, JSON.stringify(record.response),
          record.expires_at, record.request_hash, record.batch_id],
      );
    } catch (error) {
      if (sqlState(error) === '23505' && IDEMPOTENCY_UNIQUE_CONSTRAINTS.has(constraintName(error) ?? '')) {
        throw new IdempotencyKeyTakenError();
      }
      throw error;
    }
  }
}

/**
 * Memetakan event port SRS-52 ke skema audit #22.
 *
 * `committed_count` SENGAJA TIDAK dipetakan ke `row_count`. Pada #22 dan staging,
 * `row_count` berarti jumlah baris sumber yang di-stage (`import_batches.row_count`),
 * sedangkan `committed_count` adalah jumlah record yang ditulis DomainCommitWriter per kind;
 * kesamaan keduanya tidak dijamin kontrak mana pun. Field ini dibuang dari audit sampai
 * pemilik schema audit #22 memutuskan (menambah field ke allowlist = perubahan shared
 * audit schema, perlu review). Nilainya tetap tersimpan di respons idempotency.
 */
export function toAuditInput(event: CommitAuditEvent): AuditInput {
  const { committed_count: _committedCount, ...context } = event.context_safe;
  return {
    actor_id: event.actor_id,
    warehouse_id: event.warehouse_id,
    mode: event.mode,
    batch_id: event.batch_id,
    action: event.action,
    outcome: event.outcome,
    correlation_id: event.correlation_id,
    context_safe: context,
  };
}

export class PgCommitAuditWriter implements CommitAuditWriter<PgTx> {
  constructor(
    private readonly audit: Pick<AuditService, 'recordOutcome'>,
    private readonly clock: AuditClock = systemClock,
  ) {}

  async appendInTransaction(tx: PgTx, event: CommitAuditEvent): Promise<void> {
    await appendAuditEvent(tx, createAuditRecord(toAuditInput(event), this.clock));
  }

  /** `recordOutcome` sudah mencatat AUDIT_UNAVAILABLE sendiri; gagal tidak dilempar dua kali. */
  async recordAfterRollback(event: CommitAuditEvent): Promise<void> {
    await this.audit.recordOutcome(toAuditInput(event));
  }
}

/** Sumber preview tersimpan belum ada (C58-03). Menolak, bukan mengarang preview. */
export const sourceRequiredPreviewReader: PreviewReader<PgTx> = {
  async read() {
    throw new ImportCommitError('SOURCE_REQUIRED');
  },
};

/** Sumber reference revision belum disetujui (10215 butir 7). Timestamp bukan revisi bisnis. */
export const sourceRequiredReferenceReader: ReferenceRevisionReader<PgTx> = {
  async current() {
    throw new ImportCommitError('SOURCE_REQUIRED');
  },
};

export interface PgCommitWiring {
  pool: Pick<pg.Pool, 'connect'>;
  audit: Pick<AuditService, 'recordOutcome'>;
  clock: Clock;
  logger: SafeCommitLogger;
  /** Wajib eksplisit; gunakan `sourceRequiredPreviewReader` sampai C58-03 diputuskan. */
  previews: PreviewReader<PgTx>;
  /** Wajib eksplisit; gunakan `sourceRequiredReferenceReader` sampai butir 7 diputuskan. */
  references: ReferenceRevisionReader<PgTx>;
  writers: readonly DomainCommitWriter<PgTx>[];
}

export function createPgMutationDependencies(wiring: Pick<PgCommitWiring, 'pool' | 'audit' | 'clock' | 'logger'>): MutationDependencies<PgTx> {
  return {
    unitOfWork: new PgUnitOfWork(wiring.pool),
    batches: new PgBatchStore(),
    authorizer: new PgCommitAuthorizer(),
    audit: new PgCommitAuditWriter(wiring.audit, wiring.clock),
    clock: wiring.clock,
    logger: wiring.logger,
  };
}

export function createPgCommitDependencies(wiring: PgCommitWiring): CommitDependencies<PgTx> {
  return {
    ...createPgMutationDependencies(wiring),
    previews: wiring.previews,
    references: wiring.references,
    cutoffs: new PgCutoffLock(),
    writers: wiring.writers,
    idempotency: new PgIdempotencyStore(),
  };
}
