/**
 * SRS-30 D-05 (keputusan sementara, menunggu review): reuse run untuk input identik di
 * PostgreSQL. Identitas run = (stock_snapshot_id, count_session_id, rule_version).
 *
 * Pola mengikuti reconciliation-domain.postgres.test.ts: data domain UJI disisipkan langsung
 * pada gudang terisolasi, lalu router diuji dengan getPool. Tes ini hanya berjalan bila
 * SIRIS_RUN_PG_IMPORT_TESTS=true (CI), tidak dijalankan di lokal.
 */
import { randomUUID } from 'node:crypto';
import express, { type Application } from 'express';
import type { Pool, PoolClient } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createReconciliationRouter } from '../../apps/api/src/modules/reconciliation/reconciliation.routes.js';
import { correlationIdMiddleware } from '../../apps/api/src/middleware/correlation-id.js';
import { errorHandler } from '../../apps/api/src/middleware/error-handler.js';
import { closeDbPool, getDbPool } from '../../apps/api/src/shared/db/pool.js';

const enabled = process.env.SIRIS_RUN_PG_IMPORT_TESTS === 'true';

interface Fixture {
  actorId: string;
  warehouseId: string;
  snapshotId: string;
  sessionId: string;
  cutoffId: string;
  materialId: string;
  stagingId: string;
}

async function seedFixture(pool: Pool): Promise<Fixture> {
  const tag = randomUUID().slice(0, 8);
  const actor = await pool.query<{ id: string }>(
    'SELECT id::text AS id FROM users WHERE username=$1',
    [process.env.SIRIS_UJI_WAREHOUSE_USERNAME],
  );
  const actorId = actor.rows[0].id;
  const warehouse = await pool.query<{ id: string }>(
    `INSERT INTO warehouses(code, name, description, is_active)
     VALUES ($1, $2, $3, TRUE) RETURNING id::text AS id`,
    [`WHR-${tag}`, `Gudang reuse ${tag}`, 'Isolasi uji reuse run D-05'],
  );
  const warehouseId = warehouse.rows[0].id;
  const cutoff = await pool.query<{ id: string }>(
    `INSERT INTO cutoff_contexts(id, warehouse_id, cutoff_date, cutoff_time, mode, status)
     VALUES ($1, $2, '2026-12-13', '23:59:00', 'UJI', 'SIMULATED') RETURNING id::text AS id`,
    [randomUUID(), warehouseId],
  );
  const cutoffId = cutoff.rows[0].id;
  const material = await pool.query<{ id: string }>("SELECT id::text AS id FROM materials WHERE mode='UJI' ORDER BY code LIMIT 1");
  const materialId = material.rows[0].id;
  const batch = async (kind: 'STOCK' | 'COUNT') => (await pool.query<{ id: string }>(
    `INSERT INTO import_batches
       (warehouse_id, kind, mode, status, file_name, file_size_bytes, row_count, created_by, cutoff_id)
     VALUES ($1, $2, 'UJI', 'COMMITTED', $3, 16, 1, $4, $5)
     RETURNING id::text AS id`,
    [warehouseId, kind, `uji-${kind.toLowerCase()}.csv`, actorId, cutoffId],
  )).rows[0].id;
  const stockBatchId = await batch('STOCK');
  const countBatchId = await batch('COUNT');
  const snapshot = await pool.query<{ id: string }>(
    'INSERT INTO stock_snapshots(batch_id, cutoff_id) VALUES ($1, $2) RETURNING id::text AS id',
    [stockBatchId, cutoffId],
  );
  const session = await pool.query<{ id: string }>(
    'INSERT INTO count_sessions(batch_id, cutoff_id) VALUES ($1, $2) RETURNING id::text AS id',
    [countBatchId, cutoffId],
  );
  const staging = await pool.query<{ id: string }>(
    `INSERT INTO staging_rows(batch_id, row_number, raw_payload, validation_status)
     VALUES ($1, 1, '{}'::jsonb, 'VALID') RETURNING id::text AS id`,
    [stockBatchId],
  );
  await pool.query(
    `INSERT INTO stock_lines(snapshot_id, material_id, uom, system_quantity, source_row_id)
     VALUES ($1, $2, 'KG', '10.000000', $3)`,
    [snapshot.rows[0].id, materialId, staging.rows[0].id],
  );
  await pool.query(
    `INSERT INTO count_lines(session_id, material_id, uom, is_counted, physical_quantity, source_row_id)
     VALUES ($1, $2, 'KG', TRUE, '4.000000', $3)`,
    [session.rows[0].id, materialId, staging.rows[0].id],
  );
  return {
    actorId, warehouseId, snapshotId: snapshot.rows[0].id, sessionId: session.rows[0].id,
    cutoffId, materialId, stagingId: staging.rows[0].id,
  };
}

/**
 * Pool pembungkus untuk injeksi kegagalan lewat dependensi getPool (pola yang sama dengan
 * tetangga). Transaksi tetap transaksi PostgreSQL nyata; hanya INSERT reconciliation_lines
 * yang dibuat gagal setelah INSERT run terjadi.
 */
function failingLinesPool(pool: Pool): Pool {
  return {
    query: pool.query.bind(pool),
    connect: async () => {
      const client = await pool.connect();
      const wrapped = {
        release: () => client.release(),
        query: async (sql: string, params?: unknown[]) => {
          if (sql.includes('INSERT INTO reconciliation_lines')) throw new Error('injeksi kegagalan INSERT reconciliation_lines');
          return client.query(sql, params);
        },
      };
      return wrapped as unknown as PoolClient;
    },
  } as unknown as Pool;
}

function buildApp(fixture: Fixture, getPool: () => Pool = getDbPool): Application {
  const app = express();
  app.use(correlationIdMiddleware);
  app.use(express.json());
  app.use('/api/v1', createReconciliationRouter({
    authenticate: (req, _res, next) => {
      req.authContext = {
        sessionId: 'pg-test', csrfHash: 'pg-test', expiresAt: new Date(Date.now() + 3_600_000),
        actor: {
          accountId: fixture.actorId, username: 'uji_warehouse', displayName: 'UJI',
          role: 'WAREHOUSE', warehouses: [{ id: fixture.warehouseId, code: 'WHR', name: 'WHR' }],
        },
      };
      next();
    },
    csrf: (_req, _res, next) => next(),
    resolveMaterialIds: async () => new Map(),
    getPool,
  }));
  app.use(errorHandler);
  return app;
}

function createRun(app: Application, fixture: Fixture, key: string) {
  return request(app).post('/api/v1/inventory/reconciliations')
    .set('Idempotency-Key', key)
    .send({ stock_snapshot_id: fixture.snapshotId, count_session_id: fixture.sessionId });
}

async function runsFor(pool: Pool, fixture: Fixture) {
  return (await pool.query<{ id: string; rule_version: string; created_by: string; created_at: Date }>(
    `SELECT id::text AS id, rule_version, created_by::text AS created_by, created_at
     FROM reconciliation_runs WHERE stock_snapshot_id=$1 AND count_session_id=$2 ORDER BY created_at, id`,
    [fixture.snapshotId, fixture.sessionId],
  )).rows;
}

async function linesFor(pool: Pool, runId: string) {
  return (await pool.query(
    `SELECT material_id::text AS material_id, stock_line_id::text AS stock_line_id,
            count_line_id::text AS count_line_id, status, variance::text AS variance
     FROM reconciliation_lines WHERE run_id=$1 ORDER BY material_id`,
    [runId],
  )).rows;
}

async function keyRow(pool: Pool, fixture: Fixture, key: string) {
  return (await pool.query<{ status: string; response_payload: Record<string, unknown> | null }>(
    `SELECT status, response_payload FROM idempotency_records
     WHERE actor_id=$1 AND action_type='reconciliation.create' AND idempotency_key=$2`,
    [fixture.actorId, key],
  )).rows[0];
}

describe.skipIf(!enabled)('SRS-30 D-05 reuse run di PostgreSQL (keputusan sementara)', () => {
  let pool: Pool;

  beforeAll(() => { pool = getDbPool(); });
  afterAll(async () => { await closeDbPool(); });

  it('dua request bersamaan dengan key berbeda dan input identik menghasilkan tepat satu run', async () => {
    const fixture = await seedFixture(pool);
    const app = buildApp(fixture);
    const keys = [randomUUID(), randomUUID()];

    const responses = await Promise.all(keys.map((key) => createRun(app, fixture, key)));

    expect(responses.map((response) => response.status).sort(), JSON.stringify(responses.map((r) => r.body)))
      .toEqual([200, 201]);
    const runs = await runsFor(pool, fixture);
    expect(runs).toHaveLength(1);
    expect(new Set(responses.map((response) => response.body.data.run_id))).toEqual(new Set([runs[0].id]));
    expect(responses.find((response) => response.status === 200)?.body.data.reused).toBe(true);
    for (const key of keys) {
      const row = await keyRow(pool, fixture, key);
      expect(row?.status).toBe('COMPLETED');
      expect(row?.response_payload?.run_id).toBe(runs[0].id);
    }
  }, 60_000);

  it('kegagalan di tengah pembuatan run tidak meninggalkan run, lines, atau key', async () => {
    const fixture = await seedFixture(pool);
    const key = randomUUID();

    const response = await createRun(buildApp(fixture, () => failingLinesPool(pool)), fixture, key);

    expect(response.status).toBe(500);
    expect(await runsFor(pool, fixture)).toHaveLength(0);
    expect(await keyRow(pool, fixture, key)).toBeUndefined();
    const orphanLines = await pool.query(
      `SELECT 1 FROM reconciliation_lines l JOIN reconciliation_runs r ON r.id = l.run_id
       WHERE r.stock_snapshot_id=$1`,
      [fixture.snapshotId],
    );
    expect(orphanLines.rowCount).toBe(0);
  }, 60_000);

  it('request kedua dengan key berbeda tidak mengubah run lama beserta lines-nya', async () => {
    const fixture = await seedFixture(pool);
    const app = buildApp(fixture);
    const first = await createRun(app, fixture, randomUUID());
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    const runId = first.body.data.run_id as string;
    const runBefore = await runsFor(pool, fixture);
    const linesBefore = await linesFor(pool, runId);

    const second = await createRun(app, fixture, randomUUID());

    expect(second.status, JSON.stringify(second.body)).toBe(200);
    expect(second.body.data).toMatchObject({ run_id: runId, reused: true });
    expect(await runsFor(pool, fixture)).toEqual(runBefore);
    expect(await linesFor(pool, runId)).toEqual(linesBefore);
  }, 60_000);

});

/**
 * Sesi hitung kedua pada cakupan latest yang sama (gudang, mode UJI, cutoff, rule_version
 * sama) sehingga identitas run berbeda tetapi kunci cakupan D-06 sama.
 */
async function addCountSessionSameScope(pool: Pool, fixture: Fixture): Promise<string> {
  const batch = await pool.query<{ id: string }>(
    `INSERT INTO import_batches
       (warehouse_id, kind, mode, status, file_name, file_size_bytes, row_count, created_by, cutoff_id)
     VALUES ($1, 'COUNT', 'UJI', 'COMMITTED', 'uji-count-2.csv', 16, 1, $2, $3)
     RETURNING id::text AS id`,
    [fixture.warehouseId, fixture.actorId, fixture.cutoffId],
  );
  const session = await pool.query<{ id: string }>(
    'INSERT INTO count_sessions(batch_id, cutoff_id) VALUES ($1, $2) RETURNING id::text AS id',
    [batch.rows[0].id, fixture.cutoffId],
  );
  await pool.query(
    `INSERT INTO count_lines(session_id, material_id, uom, is_counted, physical_quantity, source_row_id)
     VALUES ($1, $2, 'KG', TRUE, '10.000000', $3)`,
    [session.rows[0].id, fixture.materialId, fixture.stagingId],
  );
  return session.rows[0].id;
}

/**
 * Pool pembungkus untuk interleaving terkendali (pola injeksi getPool yang sama dengan tetangga).
 * Setiap client diberi label Idempotency-Key dari kunci key route; `gate` dipanggil sebelum query
 * dijalankan, dan urutan COMMIT yang berhasil dicatat di `commits`.
 */
function gatedPool(pool: Pool, gate: (label: string, sql: string, params: unknown[]) => Promise<void>, commits: string[]): Pool {
  return {
    query: pool.query.bind(pool),
    connect: async () => {
      const client = await pool.connect();
      let label = '';
      const wrapped = {
        release: () => client.release(),
        query: async (sql: string, params?: unknown[]) => {
          const keyLock = /^reconciliation\.create:[^:]+:(.+)$/.exec(String(params?.[0] ?? ''));
          if (sql.includes('pg_advisory_xact_lock') && keyLock) label = keyLock[1] ?? '';
          await gate(label, sql, params ?? []);
          const result = await client.query(sql, params);
          if (sql.trim() === 'COMMIT') commits.push(label);
          return result;
        },
      };
      return wrapped as unknown as PoolClient;
    },
  } as unknown as Pool;
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

async function createdOrder(pool: Pool, runIds: string[]): Promise<string[]> {
  const result = await pool.query<{ id: string }>(
    'SELECT id::text AS id FROM reconciliation_runs WHERE id = ANY($1::uuid[]) ORDER BY created_at, id',
    [runIds],
  );
  return result.rows.map((row) => row.id);
}

describe.skipIf(!enabled)('SRS-30 D-06 sementara dan FOR SHARE di PostgreSQL (keputusan sementara)', () => {
  let pool: Pool;

  beforeAll(() => { pool = getDbPool(); });
  afterAll(async () => { await closeDbPool(); });

  it('D-06: dua run di cakupan sama, run pertama ditahan sebelum COMMIT; urutan created_at sama dengan urutan commit', async () => {
    const fixture = await seedFixture(pool);
    const secondSession = await addCountSessionSameScope(pool, fixture);
    const [keyA, keyB] = [randomUUID(), randomUUID()];
    const commits: string[] = [];
    const aAtCommit = deferred();
    const releaseA = deferred();
    let bFinished = false;
    const app = buildApp(fixture, () => gatedPool(pool, async (label, sql) => {
      if (label === keyA && sql.trim() === 'COMMIT') {
        aAtCommit.resolve();
        await releaseA.promise;
      }
    }, commits));

    const first = createRun(app, fixture, keyA).then((response) => response);
    await aAtCommit.promise;
    const second = request(app).post('/api/v1/inventory/reconciliations')
      .set('Idempotency-Key', keyB)
      .send({ stock_snapshot_id: fixture.snapshotId, count_session_id: secondSession })
      .then((response) => { bFinished = true; return response; });
    await new Promise((resolve) => setTimeout(resolve, 750));
    const bFinishedWhileAHeld = bFinished;
    releaseA.resolve();
    const [a, b] = await Promise.all([first, second]);

    expect([a.status, b.status], JSON.stringify([a.body, b.body])).toEqual([201, 201]);
    expect(bFinishedWhileAHeld).toBe(false);
    expect(commits).toEqual([keyA, keyB]);
    expect(await createdOrder(pool, [a.body.data.run_id, b.body.data.run_id]))
      .toEqual([a.body.data.run_id, b.body.data.run_id]);
  }, 60_000);

  it('D-06: transaksi yang mulai lebih awal tetapi commit belakangan mendapat created_at lebih akhir', async () => {
    const fixture = await seedFixture(pool);
    const secondSession = await addCountSessionSameScope(pool, fixture);
    const [keyA, keyB] = [randomUUID(), randomUUID()];
    const commits: string[] = [];
    const aAtScope = deferred();
    const releaseA = deferred();
    const app = buildApp(fixture, () => gatedPool(pool, async (label, sql, params) => {
      if (label === keyA && sql.includes('pg_advisory_xact_lock')
        && String(params[0]).startsWith('reconciliation.latest-scope')) {
        aAtScope.resolve();
        await releaseA.promise;
      }
    }, commits));

    const first = createRun(app, fixture, keyA).then((response) => response);
    await aAtScope.promise;
    const b = await request(app).post('/api/v1/inventory/reconciliations')
      .set('Idempotency-Key', keyB)
      .send({ stock_snapshot_id: fixture.snapshotId, count_session_id: secondSession });
    releaseA.resolve();
    const a = await first;

    expect([a.status, b.status], JSON.stringify([a.body, b.body])).toEqual([201, 201]);
    expect(commits).toEqual([keyB, keyA]);
    expect(await createdOrder(pool, [a.body.data.run_id, b.body.data.run_id]))
      .toEqual([b.body.data.run_id, a.body.data.run_id]);
  }, 60_000);

  it('FOR SHARE: snapshot dan sesi hitung yang dipakai tidak bisa diubah sebelum run commit', async () => {
    const fixture = await seedFixture(pool);
    const key = randomUUID();
    const atInsert = deferred();
    const release = deferred();
    const app = buildApp(fixture, () => gatedPool(pool, async (label, sql) => {
      if (label === key && sql.includes('INSERT INTO reconciliation_runs')) {
        atInsert.resolve();
        await release.promise;
      }
    }, []));
    const tryUpdate = async (table: 'stock_snapshots' | 'count_sessions', id: string): Promise<string> => {
      const other = await pool.connect();
      try {
        await other.query('BEGIN');
        await other.query("SET LOCAL lock_timeout = '500ms'");
        await other.query(`UPDATE ${table} SET cutoff_id = cutoff_id WHERE id = $1`, [id]);
        return 'UPDATED';
      } catch (error) {
        return (error as { code?: string }).code ?? 'ERROR';
      } finally {
        await other.query('ROLLBACK').catch(() => undefined);
        other.release();
      }
    };

    const pending = createRun(app, fixture, key).then((response) => response);
    await atInsert.promise;
    const whileHeld = {
      stock: await tryUpdate('stock_snapshots', fixture.snapshotId),
      count: await tryUpdate('count_sessions', fixture.sessionId),
    };
    release.resolve();
    const response = await pending;
    const afterCommit = await tryUpdate('count_sessions', fixture.sessionId);

    expect(response.status, JSON.stringify(response.body)).toBe(201);
    expect(whileHeld).toEqual({ stock: '55P03', count: '55P03' });
    expect(afterCommit).toBe('UPDATED');
  }, 60_000);
});
