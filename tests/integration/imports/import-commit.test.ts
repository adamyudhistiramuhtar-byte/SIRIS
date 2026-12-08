/**
 * SRS-52 Fase B — commit/cancel idempotency di atas PostgreSQL 16.6 UJI.
 *
 * Status: DITULIS, BELUM DIJALANKAN. Tanpa DATABASE_URL/DATABASE_MIGRATION_URL seluruh
 * suite di-skip (bukan PASS). Eksekusi formal ditunda ke fase QA Sprint 5.
 *
 * Setiap test memakai schema terisolasi dari `createUjiDatabase` (001–008), lalu
 * menerapkan migrasi PROPOSED 012 dari database/migrations/proposed/ secara eksplisit
 * hanya ke schema uji tersebut.
 *
 * Domain writer pada test ini adalah test double yang menulis ke tabel khusus test
 * (`srs52_test_domain_writes`), bukan tabel domain nyata; writer COUNT nyata milik SRS-27.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createUjiDatabase, ujiConnection, ujiFixture, UjiClock } from '../../helpers/uji-database.js';
import { AuditService } from '../../../apps/api/src/modules/audit/audit.service.js';
import { CancelService, CommitService } from '../../../apps/api/src/modules/import-commit/commit.service.js';
import {
  createPgCommitDependencies,
  createPgMutationDependencies,
  PgUnitOfWork,
  TransactionRolledBackError,
  type PgTx,
} from '../../../apps/api/src/modules/import-commit/commit-pg.adapters.js';
import type { CommitActor, DomainCommitWriter, PreviewReader, ReferenceRevisionReader } from '../../../apps/api/src/modules/import-commit/commit-ports.js';

const MIGRATION_012 = new URL('../../../database/migrations/proposed/012_import_commit_idempotency.sql', import.meta.url);
const FINGERPRINT = 'f'.repeat(64);
const RETENTION_MS = 30 * 60 * 1000; // Nilai uji; retensi final PROPOSED (10215 butir 3).
const warehouse = ujiFixture.warehouses[0].id;
const owner: CommitActor = {
  actor_id: ujiFixture.actors[1].id, role: ujiFixture.actors[1].role, warehouse_ids: ujiFixture.actors[1].warehouse_ids,
};

describe.skipIf(!process.env.DATABASE_URL || !process.env.DATABASE_MIGRATION_URL)('SRS-52 Fase B / PostgreSQL16.6 UJI', () => {
  let db: Awaited<ReturnType<typeof createUjiDatabase>>;
  let clock: UjiClock;
  let logger: { error: ReturnType<typeof vi.fn> };

  async function asMigrator<T>(work: (client: pg.Client) => Promise<T>): Promise<T> {
    const client = new pg.Client({ connectionString: ujiConnection(process.env.DATABASE_MIGRATION_URL, 'siris_migrator') });
    await client.connect();
    try {
      await client.query(`SET search_path TO ${db.schema},public`);
      return await work(client);
    } finally {
      await client.end();
    }
  }

  async function apply012(): Promise<void> {
    const sql = await readFile(MIGRATION_012, 'utf8');
    await asMigrator((client) => client.query(sql));
  }

  async function insertBatch(status = 'VALIDATED', createdBy = owner.actor_id): Promise<string> {
    const id = randomUUID();
    await db.pool.query(
      `INSERT INTO import_batches (id, warehouse_id, kind, mode, status, file_name, file_size_bytes, row_count, created_by)
       VALUES ($1, $2, 'COUNT', 'UJI', $3, 'UJI-fixture.json', 10, 2, $4)`,
      [id, warehouse, status, createdBy],
    );
    return id;
  }

  const previews: PreviewReader<PgTx> = {
    async read(_tx, _actor, batch) {
      return {
        batch_id: batch.id, fingerprint: FINGERPRINT, expires_at: new Date(clock.now().getTime() + 60_000),
        reference_revision: 'UJI-REV-1', error_count: 0, warning_issue_ids: [],
      };
    },
  };
  const references: ReferenceRevisionReader<PgTx> = { async current() { return 'UJI-REV-1'; } };

  function testWriter(options: { failAfterWrite?: boolean; delayMs?: number } = {}): DomainCommitWriter<PgTx> & { calls: number } {
    const writer = {
      kind: 'COUNT' as const,
      calls: 0,
      async write(tx: PgTx, batch: { id: string }) {
        writer.calls += 1;
        await tx.query('INSERT INTO srs52_test_domain_writes (batch_id) VALUES ($1)', [batch.id]);
        if (options.delayMs) await tx.query('SELECT pg_sleep($1)', [options.delayMs / 1000]);
        if (options.failAfterWrite) throw new Error('INJECTED_DOMAIN_FAILURE');
        return { committed_count: 2 };
      },
    };
    return writer;
  }

  function services(writer = testWriter(), pool: Pick<pg.Pool, 'connect'> = db.pool) {
    const audit = new AuditService(db.pool, logger, clock);
    const deps = createPgCommitDependencies({ pool, audit, clock, logger, previews, references, writers: [writer] });
    return {
      commit: new CommitService(deps, { idempotencyRetentionMs: RETENTION_MS }),
      cancel: new CancelService(createPgMutationDependencies({ pool, audit, clock, logger })),
      writer,
    };
  }

  function commitCommand(batchId: string, key = 'key-1', fingerprint = FINGERPRINT) {
    return {
      actor: owner, batch_id: batchId, idempotency_key: key, correlation_id: randomUUID(),
      body: { preview_fingerprint: fingerprint, acknowledged_warnings: [] },
    };
  }

  async function count(sql: string, values: unknown[] = []): Promise<number> {
    return (await db.pool.query(`SELECT count(*)::int AS n FROM ${sql}`, values)).rows[0].n;
  }

  beforeEach(async () => {
    db = await createUjiDatabase();
    clock = new UjiClock();
    logger = { error: vi.fn() };
    await asMigrator(async (client) => {
      await client.query('CREATE TABLE srs52_test_domain_writes (batch_id UUID NOT NULL REFERENCES import_batches(id))');
      await client.query('GRANT SELECT, INSERT ON srs52_test_domain_writes TO siris_app');
    });
  });
  afterEach(async () => { await db?.dispose(); });

  describe('migrasi PROPOSED 012', () => {
    it('menambah kolom dan constraint tanpa menghapus UNIQUE global 001, dan aman diulang', async () => {
      await apply012();
      await apply012();
      const constraints = (await db.pool.query(
        `SELECT conname FROM pg_constraint WHERE conrelid = 'idempotency_records'::regclass ORDER BY conname`,
      )).rows.map((row) => row.conname);
      expect(constraints).toEqual(expect.arrayContaining([
        'ck_srs52_import_commit_record', 'ck_srs52_request_hash_format', 'fk_srs52_idempotency_batch', 'idempotency_records_idempotency_key_key',
      ]));
      const indexes = (await db.pool.query(`SELECT indexname FROM pg_indexes WHERE tablename = 'idempotency_records' AND schemaname = $1`, [db.schema])).rows.map((r) => r.indexname);
      expect(indexes).toEqual(expect.arrayContaining(['uq_srs52_idempotency_scope', 'ix_srs52_idempotency_batch']));
    });

    it('mempertahankan baris lama action_type lain tanpa mengisi nilai karangan', async () => {
      await db.pool.query(`INSERT INTO idempotency_records (idempotency_key, actor_id, action_type, status, expires_at)
        VALUES ('legacy-1', NULL, 'auth.login', 'DONE', now())`);
      await apply012();
      const row = (await db.pool.query(`SELECT request_hash, batch_id, status FROM idempotency_records WHERE idempotency_key = 'legacy-1'`)).rows[0];
      expect(row).toEqual({ request_hash: null, batch_id: null, status: 'DONE' });
    });

    it('menolak atomik bila ada baris import.commit lama tanpa sumber request_hash', async () => {
      await db.pool.query(`INSERT INTO idempotency_records (idempotency_key, actor_id, action_type, status, expires_at)
        VALUES ('legacy-commit', $1, 'import.commit', 'DONE', now())`, [owner.actor_id]);
      await expect(apply012()).rejects.toMatchObject({ code: 'P0001' });
      const columns = (await db.pool.query(
        `SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'idempotency_records'`, [db.schema],
      )).rows.map((r) => r.column_name);
      expect(columns).not.toContain('request_hash');
    });

    it('CHECK menolak record import.commit tanpa hash/batch/actor dan hash bukan hex 64', async () => {
      await apply012();
      const batchId = await insertBatch();
      const insert = (hash: string | null, actor: string | null, batch: string | null) => db.pool.query(
        `INSERT INTO idempotency_records (idempotency_key, actor_id, action_type, status, response_payload, expires_at, request_hash, batch_id)
         VALUES ($1, $2, 'import.commit', 'SUCCEEDED', '{}'::jsonb, now(), $3, $4)`, [randomUUID(), actor, hash, batch]);
      await expect(insert(null, owner.actor_id, batchId)).rejects.toMatchObject({ code: '23514' });
      await expect(insert('A'.repeat(64), owner.actor_id, batchId)).rejects.toMatchObject({ code: '23514' });
      await expect(insert('a'.repeat(64), null, batchId)).rejects.toMatchObject({ code: '23514' });
      await expect(insert('a'.repeat(64), owner.actor_id, null)).rejects.toMatchObject({ code: '23514' });
    });
  });

  describe('service commit/cancel di atas adapter PostgreSQL', () => {
    beforeEach(async () => { await apply012(); });

    it('commit menulis domain, audit SUCCESS, state COMMITTED, dan record idempotency dalam satu transaksi', async () => {
      const batchId = await insertBatch();
      const { commit, writer } = services();
      await expect(commit.commit(commitCommand(batchId))).resolves.toEqual({ batch_id: batchId, state: 'COMMITTED', committed_count: 2 });
      expect(writer.calls).toBe(1);
      expect((await db.pool.query('SELECT status FROM import_batches WHERE id = $1', [batchId])).rows[0].status).toBe('COMMITTED');
      expect((await db.pool.query(`SELECT outcome, context_safe FROM audit_events WHERE action = 'import.commit'`)).rows)
        .toEqual([{ outcome: 'SUCCESS', context_safe: { kind: 'COUNT', row_count: 2 } }]);
      expect(await count(`idempotency_records WHERE batch_id = $1 AND status = 'SUCCEEDED'`, [batchId])).toBe(1);
    });

    it('key sama + body sama berurutan: replay tanpa domain write atau audit SUCCESS kedua', async () => {
      const batchId = await insertBatch();
      const { commit, writer } = services();
      const first = await commit.commit(commitCommand(batchId));
      clock.advance(RETENTION_MS * 2); // Replay tetap dihormati setelah expiry (fail-closed).
      await expect(commit.commit(commitCommand(batchId))).resolves.toEqual(first);
      expect(writer.calls).toBe(1);
      expect(await count(`audit_events WHERE action = 'import.commit' AND outcome = 'SUCCESS'`)).toBe(1);
    });

    it('dua koneksi paralel key sama + body sama: satu domain write, respons identik', async () => {
      const batchId = await insertBatch();
      const { commit, writer } = services(testWriter({ delayMs: 200 }));
      const results = await Promise.all([commit.commit(commitCommand(batchId)), commit.commit(commitCommand(batchId))]);
      expect(results[0]).toEqual(results[1]);
      expect(writer.calls).toBe(1);
      expect(await count('srs52_test_domain_writes')).toBe(1);
    });

    it('dua koneksi paralel key sama + body beda pada dua batch: satu sukses, satu IDEMPOTENCY_CONFLICT', async () => {
      const [a, b] = [await insertBatch(), await insertBatch()];
      const { commit } = services(testWriter({ delayMs: 200 }));
      const settled = await Promise.allSettled([commit.commit(commitCommand(a)), commit.commit(commitCommand(b))]);
      expect(settled.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(settled.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'IDEMPOTENCY_CONFLICT' } });
      expect(await count('srs52_test_domain_writes')).toBe(1);
      expect(await count(`import_batches WHERE status = 'COMMITTED'`)).toBe(1);
    });

    it('key sama + fingerprint beda pada batch sama: IDEMPOTENCY_CONFLICT', async () => {
      const batchId = await insertBatch();
      const { commit } = services();
      await commit.commit(commitCommand(batchId));
      await expect(commit.commit(commitCommand(batchId, 'key-1', 'e'.repeat(64)))).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    });

    it('fault injection setelah domain write tidak meninggalkan data parsial; audit FAILURE di koneksi baru', async () => {
      const batchId = await insertBatch();
      const { commit } = services(testWriter({ failAfterWrite: true }));
      await expect(commit.commit(commitCommand(batchId))).rejects.toMatchObject({ code: 'TRANSACTION_FAILED' });
      expect(await count('srs52_test_domain_writes')).toBe(0);
      expect(await count('idempotency_records')).toBe(0);
      expect((await db.pool.query('SELECT status FROM import_batches WHERE id = $1', [batchId])).rows[0].status).toBe('VALIDATED');
      expect((await db.pool.query(`SELECT outcome, context_safe FROM audit_events WHERE action = 'import.commit'`)).rows)
        .toEqual([{ outcome: 'FAILURE', context_safe: { reason_code: 'TRANSACTION_FAILED' } }]);
      // Retry dengan key sama setelah kegagalan dijalankan ulang, bukan replay.
      const retry = services();
      await expect(retry.commit.commit(commitCommand(batchId))).resolves.toMatchObject({ state: 'COMMITTED' });
    });

    it('COMMIT terputus: TRANSACTION_OUTCOME_UNKNOWN tanpa audit FAILURE palsu', async () => {
      const batchId = await insertBatch();
      const failingPool: Pick<pg.Pool, 'connect'> = {
        async connect() {
          const client = await db.pool.connect();
          const query = client.query.bind(client) as (...args: unknown[]) => Promise<unknown>;
          (client as unknown as { query: unknown }).query = async (...args: unknown[]) => {
            if (args[0] === 'COMMIT') throw Object.assign(new Error('connection lost'), { code: '08006' });
            return query(...args);
          };
          return client;
        },
      };
      const { commit } = services(testWriter(), failingPool);
      await expect(commit.commit(commitCommand(batchId))).rejects.toMatchObject({ code: 'TRANSACTION_OUTCOME_UNKNOWN' });
      expect(await count(`audit_events WHERE outcome = 'FAILURE'`)).toBe(0);
      expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ code: 'IMPORT_MUTATION_OUTCOME_UNKNOWN' }));
    });

    it('PgUnitOfWork: error SQL yang ditelan di dalam work membuat COMMIT dijawab ROLLBACK, tanpa data tersimpan', async () => {
      // Pertahanan berlapis: CommitService selalu menjalankan query lanjutan setelah writer,
      // jadi skenario ini belum terjangkau lewat service; diuji langsung pada UnitOfWork.
      const batchId = await insertBatch();
      const error = await new PgUnitOfWork(db.pool).transaction(async (tx) => {
        await tx.query('INSERT INTO srs52_test_domain_writes (batch_id) VALUES ($1)', [batchId]);
        try { await tx.query('SELECT 1/0'); } catch { /* sengaja ditelan: transaksi kini aborted */ }
        return 'bukan sukses';
      }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(TransactionRolledBackError);
      expect(await count('srs52_test_domain_writes')).toBe(0);
    });

    it('commit vs cancel paralel pada batch sama: tepat satu state terminal', async () => {
      const batchId = await insertBatch();
      const { commit, cancel } = services(testWriter({ delayMs: 200 }));
      const settled = await Promise.allSettled([
        commit.commit(commitCommand(batchId)),
        cancel.cancel({ actor: owner, batch_id: batchId, correlation_id: randomUUID(), body: { reason: 'UJI' } }),
      ]);
      expect(settled.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(settled.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'STATE_CONFLICT' } });
      const status = (await db.pool.query('SELECT status FROM import_batches WHERE id = $1', [batchId])).rows[0].status;
      expect(['COMMITTED', 'CANCELLED']).toContain(status);
      expect(await count('srs52_test_domain_writes')).toBe(status === 'COMMITTED' ? 1 : 0);
    });

    it('batch CANCELLED tidak dapat di-commit', async () => {
      const batchId = await insertBatch();
      const { commit, cancel } = services();
      await cancel.cancel({ actor: owner, batch_id: batchId, correlation_id: randomUUID(), body: { reason: 'UJI' } });
      await expect(commit.commit(commitCommand(batchId))).rejects.toMatchObject({ code: 'STATE_CONFLICT' });
      expect((await db.pool.query(`SELECT outcome, context_safe FROM audit_events WHERE action = 'import.cancel'`)).rows)
        .toEqual([{ outcome: 'CANCELLED', context_safe: { kind: 'COUNT', reason_code: 'USER_CANCELLED' } }]);
    });

    it('bukan pemilik batch atau role lain: FORBIDDEN, audit DENIED, tanpa domain write', async () => {
      const batchId = await insertBatch('VALIDATED', ujiFixture.actors[0].id);
      const { commit, writer } = services();
      await expect(commit.commit(commitCommand(batchId))).rejects.toMatchObject({ code: 'FORBIDDEN' });
      const purchasing: CommitActor = { actor_id: ujiFixture.actors[0].id, role: 'PURCHASING', warehouse_ids: ujiFixture.actors[0].warehouse_ids };
      await expect(commit.commit({ ...commitCommand(batchId), actor: purchasing })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(writer.calls).toBe(0);
      expect(await count(`audit_events WHERE outcome = 'DENIED'`)).toBe(2);
    });
  });
});
