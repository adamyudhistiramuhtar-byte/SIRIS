/**
 * SRS-30: konteks, retry, dan versi run pada POST /inventory/reconciliations (develop).
 *
 * Tes ini memakai fake pool dan fake client transaksi yang didefinisikan lokal di file ini.
 * Fake menyimpan state "committed" dan state transaksi terpisah: BEGIN menyalin state,
 * COMMIT menggantinya, ROLLBACK membuangnya. Fake mengenali query lewat potongan SQL route
 * yang berlaku sekarang, jadi tes ini membuktikan perilaku route terhadap fake, bukan
 * terhadap PostgreSQL. Bukti database nyata tetap memerlukan tes integrasi PostgreSQL.
 *
 * Kode ACTUAL mengikuti PMD-05 (422 MODE_NOT_ENABLED). Keputusan D-05/D-06 (Jira SRS-38
 * komentar 10153 butir 4) belum diimplementasikan di develop sehingga hanya dicatat sebagai
 * it.todo di bagian akhir.
 */
import express, { type Application, type RequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { UserRole } from '@siris/contracts';
import { correlationIdMiddleware } from '../middleware/correlation-id.js';
import { errorHandler } from '../middleware/error-handler.js';
import { RECONCILIATION_RULE_VERSION } from '../modules/reconciliation/reconciliation-engine.js';
import { createReconciliationRouter } from '../modules/reconciliation/reconciliation.routes.js';

const ACTOR = '10000000-0000-4000-8000-000000000001';
const OTHER_ACTOR = '10000000-0000-4000-8000-000000000002';
const WAREHOUSE = '00000000-0000-4000-8000-000000000001';
const OTHER_WAREHOUSE = '00000000-0000-4000-8000-000000000009';
const CUTOFF = '30000000-0000-4000-8000-000000000001';
const OTHER_CUTOFF = '30000000-0000-4000-8000-000000000009';
const SNAPSHOT = '40000000-0000-4000-8000-000000000001';
const SESSION = '50000000-0000-4000-8000-000000000001';
const SESSION_B = '50000000-0000-4000-8000-000000000002';
const MATERIAL_A = '20000000-0000-4000-8000-000000000001';
const MATERIAL_B = '20000000-0000-4000-8000-000000000002';
const KEY_1 = '11111111-1111-4111-8111-111111111111';
const KEY_2 = '22222222-2222-4222-8222-222222222222';

interface SourceRow {
  id: string;
  cutoff_id: string;
  warehouse_id: string;
  mode: 'UJI' | 'ACTUAL';
  created_by: string;
  status: string;
  kind: string;
}

interface StockLine { id: string; material_id: string; uom: string; system_quantity: string }
interface CountLine { id: string; material_id: string; uom: string; is_counted: boolean; physical_quantity: string | null }
interface RunRow { id: string; stock_snapshot_id: string; count_session_id: string; created_by: string; rule_version: string }
interface LineRow { run_id: string; material_id: string; stock_line_id: string | null; count_line_id: string | null; status: string; variance: string | null }
interface KeyRow { idempotency_key: string; actor_id: string; status: string; response_payload: Record<string, unknown> | null }
interface AuditRow { action: string; outcome: string; context_safe: Record<string, unknown> }

interface State {
  runs: RunRow[];
  lines: LineRow[];
  keys: KeyRow[];
  audit: AuditRow[];
}

type Fault = 'reconciliation_lines' | 'audit_events' | null;

function emptyState(): State {
  return { runs: [], lines: [], keys: [], audit: [] };
}

/** Fake lokal: hanya mengenali query yang dipakai route POST /inventory/reconciliations. */
class FakeReconciliationDb {
  committed: State = emptyState();
  snapshots = new Map<string, SourceRow>();
  sessions = new Map<string, SourceRow>();
  stockLines = new Map<string, StockLine[]>();
  countLines = new Map<string, CountLine[]>();
  fault: Fault = null;
  rollbacks = 0;
  private runCounter = 0;

  pool() {
    return {
      connect: async () => this.client(),
      // Audit FAILURE ditulis lewat pool di luar transaksi operasi.
      query: async (sql: string, params: unknown[] = []) => {
        if (sql.includes('INSERT INTO audit_events')) {
          this.committed.audit.push({
            action: 'reconciliation.create',
            outcome: 'FAILURE',
            context_safe: JSON.parse(String(params[3])) as Record<string, unknown>,
          });
          return { rows: [], rowCount: 1 };
        }
        throw new Error(`Query pool tidak dikenal fake: ${sql}`);
      },
    };
  }

  private client() {
    let tx: State | null = null;
    const view = (): State => tx ?? this.committed;
    return {
      release: () => undefined,
      query: async (sql: string, params: unknown[] = []) => {
        const text = sql.trim();
        if (text === 'BEGIN') {
          tx = structuredClone(this.committed);
          return { rows: [] };
        }
        if (text === 'COMMIT') {
          if (tx) this.committed = tx;
          tx = null;
          return { rows: [] };
        }
        if (text === 'ROLLBACK') {
          this.rollbacks += 1;
          tx = null;
          return { rows: [] };
        }
        if (text.includes('pg_advisory_xact_lock')) return { rows: [] };
        if (text.includes('FROM idempotency_records')) {
          const row = view().keys.find((key) => key.actor_id === params[0] && key.idempotency_key === params[1]);
          return { rows: row ? [{ status: row.status, response_payload: row.response_payload }] : [] };
        }
        if (text.includes('INSERT INTO idempotency_records')) {
          view().keys.push({
            idempotency_key: String(params[0]), actor_id: String(params[1]), status: 'IN_PROGRESS', response_payload: null,
          });
          return { rows: [], rowCount: 1 };
        }
        if (text.includes('UPDATE idempotency_records')) {
          const row = view().keys.find((key) => key.actor_id === params[0] && key.idempotency_key === params[1]);
          if (row) {
            row.status = 'COMPLETED';
            row.response_payload = JSON.parse(String(params[2])) as Record<string, unknown>;
          }
          return { rows: [], rowCount: row ? 1 : 0 };
        }
        if (text.includes('FROM stock_snapshots')) {
          const row = this.snapshots.get(String(params[0]));
          return { rows: row ? [row] : [] };
        }
        if (text.includes('FROM count_sessions')) {
          const row = this.sessions.get(String(params[0]));
          return { rows: row ? [row] : [] };
        }
        if (text.includes('FROM stock_lines')) return { rows: this.stockLines.get(String(params[0])) ?? [] };
        if (text.includes('FROM count_lines')) return { rows: this.countLines.get(String(params[0])) ?? [] };
        if (text.includes('INSERT INTO reconciliation_runs')) {
          this.runCounter += 1;
          const id = `90000000-0000-4000-8000-${String(this.runCounter).padStart(12, '0')}`;
          view().runs.push({
            id,
            stock_snapshot_id: String(params[0]),
            count_session_id: String(params[1]),
            created_by: String(params[2]),
            rule_version: String(params[3]),
          });
          return { rows: [{ id }] };
        }
        if (text.includes('INSERT INTO reconciliation_lines')) {
          view().lines.push({
            run_id: String(params[0]),
            material_id: String(params[1]),
            stock_line_id: (params[2] as string | null) ?? null,
            count_line_id: (params[3] as string | null) ?? null,
            status: String(params[4]),
            variance: (params[5] as string | null) ?? null,
          });
          if (this.fault === 'reconciliation_lines') throw new Error('fault setelah INSERT reconciliation_lines');
          return { rows: [], rowCount: 1 };
        }
        if (text.includes('INSERT INTO audit_events')) {
          if (this.fault === 'audit_events') throw new Error('fault saat INSERT audit_events');
          view().audit.push({
            action: String(params[4]),
            outcome: String(params[5]),
            context_safe: JSON.parse(String(params[8])) as Record<string, unknown>,
          });
          return { rows: [], rowCount: 1 };
        }
        throw new Error(`Query client tidak dikenal fake: ${text}`);
      },
    };
  }
}

function source(overrides: Partial<SourceRow> & Pick<SourceRow, 'id' | 'kind'>): SourceRow {
  return {
    cutoff_id: CUTOFF,
    warehouse_id: WAREHOUSE,
    mode: 'UJI',
    created_by: ACTOR,
    status: 'COMMITTED',
    ...overrides,
  };
}

let db: FakeReconciliationDb;

function authenticateAs(role: UserRole, warehouseIds: readonly string[]): RequestHandler {
  return (req, _res, next) => {
    req.authContext = {
      sessionId: 'test-session',
      csrfHash: 'test-csrf',
      expiresAt: new Date(Date.now() + 3_600_000),
      actor: {
        accountId: ACTOR,
        username: 'uji-warehouse',
        displayName: 'UJI Warehouse',
        role,
        warehouses: warehouseIds.map((id) => ({ id, code: id, name: id })),
      },
    };
    next();
  };
}

function buildApp(warehouseIds: readonly string[] = [WAREHOUSE]): Application {
  const app = express();
  app.use(correlationIdMiddleware);
  app.use(express.json());
  app.use('/api/v1', createReconciliationRouter({
    authenticate: authenticateAs('WAREHOUSE', warehouseIds),
    csrf: (_req, _res, next) => next(),
    resolveMaterialIds: async () => new Map(),
    getPool: () => db.pool() as never,
  }));
  app.use(errorHandler);
  return app;
}

function createRun(
  app: Application,
  body: { stock_snapshot_id: string; count_session_id: string },
  key = KEY_1,
) {
  return request(app).post('/api/v1/inventory/reconciliations').set('Idempotency-Key', key).send(body);
}

const VALID_BODY = { stock_snapshot_id: SNAPSHOT, count_session_id: SESSION };

beforeEach(() => {
  db = new FakeReconciliationDb();
  db.snapshots.set(SNAPSHOT, source({ id: SNAPSHOT, kind: 'STOCK' }));
  db.sessions.set(SESSION, source({ id: SESSION, kind: 'COUNT' }));
  db.stockLines.set(SNAPSHOT, [
    { id: 'stock-line-a', material_id: MATERIAL_A, uom: 'KG', system_quantity: '10.000000' },
    { id: 'stock-line-b', material_id: MATERIAL_B, uom: 'L', system_quantity: '7.250000' },
  ]);
  db.countLines.set(SESSION, [
    { id: 'count-line-a', material_id: MATERIAL_A, uom: 'KG', is_counted: true, physical_quantity: '8.000000' },
    { id: 'count-line-b', material_id: MATERIAL_B, uom: 'L', is_counted: false, physical_quantity: null },
  ]);
});

describe('SRS-30 POST /inventory/reconciliations: penolakan konteks', () => {
  it('gudang snapshot di luar assignment sesi ditolak 403 tanpa run dan tanpa key', async () => {
    db.snapshots.set(SNAPSHOT, source({ id: SNAPSHOT, kind: 'STOCK', warehouse_id: OTHER_WAREHOUSE }));

    const response = await createRun(buildApp(), VALID_BODY);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(db.committed.runs).toHaveLength(0);
    expect(db.committed.keys).toHaveLength(0);
  });

  it.each([
    ['snapshot', () => db.snapshots.set(SNAPSHOT, source({ id: SNAPSHOT, kind: 'STOCK', created_by: OTHER_ACTOR }))],
    ['sesi hitung', () => db.sessions.set(SESSION, source({ id: SESSION, kind: 'COUNT', created_by: OTHER_ACTOR }))],
  ])('%s milik pengguna lain ditolak 404 tanpa run dan tanpa key', async (_label, arrange) => {
    arrange();

    const response = await createRun(buildApp(), VALID_BODY);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(db.committed.runs).toHaveLength(0);
    expect(db.committed.keys).toHaveLength(0);
  });

  it.each([
    ['snapshot', () => db.snapshots.set(SNAPSHOT, source({ id: SNAPSHOT, kind: 'STOCK', mode: 'ACTUAL' }))],
    ['sesi hitung', () => db.sessions.set(SESSION, source({ id: SESSION, kind: 'COUNT', mode: 'ACTUAL' }))],
  ])('%s ACTUAL ditolak 422 MODE_NOT_ENABLED tanpa run (PMD-05)', async (_label, arrange) => {
    arrange();

    const response = await createRun(buildApp(), VALID_BODY);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('MODE_NOT_ENABLED');
    expect(db.committed.runs).toHaveLength(0);
    expect(db.committed.lines).toHaveLength(0);
  });

  it.each([
    ['cutoff berbeda', { cutoff_id: OTHER_CUTOFF }, 'CUTOFF_MISMATCH'],
    ['gudang berbeda', { warehouse_id: OTHER_WAREHOUSE }, 'WAREHOUSE_MISMATCH'],
  ])('STOCK vs COUNT dengan %s ditolak 422 oleh engine; key tidak terbakar', async (_label, override, code) => {
    db.sessions.set(SESSION_B, source({ id: SESSION_B, kind: 'COUNT', ...override }));
    db.countLines.set(SESSION_B, db.countLines.get(SESSION) ?? []);
    const app = buildApp();

    const rejected = await createRun(app, { stock_snapshot_id: SNAPSHOT, count_session_id: SESSION_B });

    expect(rejected.status).toBe(422);
    expect(rejected.body.error.code).toBe(code);
    expect(db.committed.runs).toHaveLength(0);
    expect(db.committed.keys).toHaveLength(0);

    const retry = await createRun(app, VALID_BODY);

    expect(retry.status).toBe(201);
    expect(db.committed.runs).toHaveLength(1);
    expect(db.committed.keys).toEqual([
      expect.objectContaining({ idempotency_key: KEY_1, status: 'COMPLETED' }),
    ]);
  });
});

describe('SRS-30 POST /inventory/reconciliations: retry per Idempotency-Key', () => {
  it('key sama dengan body sama mengembalikan replay tanpa run baru', async () => {
    const app = buildApp();
    const first = await createRun(app, VALID_BODY);
    const replay = await createRun(app, VALID_BODY);

    expect(first.status).toBe(201);
    expect(replay.status).toBe(200);
    expect(replay.body.data).toMatchObject({ run_id: first.body.data.run_id, replayed: true });
    expect(db.committed.runs).toHaveLength(1);
  });

  it('key sama dengan body berbeda ditolak 409 IDEMPOTENCY_CONFLICT tanpa run baru', async () => {
    db.sessions.set(SESSION_B, source({ id: SESSION_B, kind: 'COUNT' }));
    db.countLines.set(SESSION_B, db.countLines.get(SESSION) ?? []);
    const app = buildApp();
    await createRun(app, VALID_BODY);

    const conflict = await createRun(app, { stock_snapshot_id: SNAPSHOT, count_session_id: SESSION_B });

    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('IDEMPOTENCY_CONFLICT');
    expect(db.committed.runs).toHaveLength(1);
  });
});

describe('SRS-30 POST /inventory/reconciliations: rollback', () => {
  /*
   * Batas bukti: fake hanya membuktikan route memanggil ROLLBACK dan tidak ada INSERT yang
   * tersisa di state committed fake. Bukti nyata "rollback tidak meninggalkan hasil parsial"
   * tetap memerlukan PostgreSQL.
   */
  it.each([
    ['setelah INSERT run, saat INSERT lines', 'reconciliation_lines' as const],
    ['setelah INSERT run dan lines, saat INSERT audit SUCCESS', 'audit_events' as const],
  ])('gagal %s: tidak ada run, lines, atau key tersisa; audit FAILURE tercatat', async (_label, fault) => {
    db.fault = fault;

    const response = await createRun(buildApp(), VALID_BODY);

    expect(response.status).toBe(500);
    expect(db.rollbacks).toBe(1);
    expect(db.committed.runs).toHaveLength(0);
    expect(db.committed.lines).toHaveLength(0);
    expect(db.committed.keys).toHaveLength(0);
    expect(db.committed.audit).toEqual([
      expect.objectContaining({ outcome: 'FAILURE', context_safe: { failure_code: 'TRANSACTION_FAILED' } }),
    ]);
  });
});

describe('SRS-30 POST /inventory/reconciliations: histori dan versi run', () => {
  it('run kedua dengan input lain tidak mengubah run pertama beserta lines-nya', async () => {
    db.sessions.set(SESSION_B, source({ id: SESSION_B, kind: 'COUNT' }));
    db.countLines.set(SESSION_B, [
      { id: 'count-line-a2', material_id: MATERIAL_A, uom: 'KG', is_counted: true, physical_quantity: '10.000000' },
    ]);
    const app = buildApp();
    const first = await createRun(app, VALID_BODY);
    const firstRunId = first.body.data.run_id as string;
    const firstRun = structuredClone(db.committed.runs.find((run) => run.id === firstRunId));
    const firstLines = structuredClone(db.committed.lines.filter((line) => line.run_id === firstRunId));

    const second = await createRun(app, { stock_snapshot_id: SNAPSHOT, count_session_id: SESSION_B }, KEY_2);

    expect(second.status).toBe(201);
    expect(second.body.data.run_id).not.toBe(firstRunId);
    expect(db.committed.runs).toHaveLength(2);
    expect(db.committed.runs.find((run) => run.id === firstRunId)).toEqual(firstRun);
    expect(db.committed.lines.filter((line) => line.run_id === firstRunId)).toEqual(firstLines);
  });

  it('rule_version yang tersimpan sama dengan rule_version pada respons', async () => {
    const response = await createRun(buildApp(), VALID_BODY);

    expect(response.status).toBe(201);
    expect(response.body.data.rule_version).toBe(RECONCILIATION_RULE_VERSION);
    expect(db.committed.runs[0]?.rule_version).toBe(response.body.data.rule_version);
  });
});

/*
 * Keputusan D-05 dan D-06 berasal dari Jira SRS-38 komentar 10153 butir 4. Implementasinya
 * belum ada di develop; rincian teknis (fingerprint, unique key, bentuk respons reuse,
 * sumber urutan commit) masih usulan di dokumen SRS-38. Kunci FOR SHARE pada snapshot dan
 * sesi juga belum ada di route.
 */
describe('SRS-30 menunggu implementasi (bukan tes)', () => {
  it.todo('D-05: input identik dengan Idempotency-Key berbeda memakai ulang run yang ada');
  it.todo('konkurensi: dua request bersamaan dengan input identik tidak menghasilkan dua run');
  it.todo('D-06: latest run dipilih dari urutan keberhasilan commit, bukan dari created_at');
  it.todo('snapshot dan sesi hitung dikunci FOR SHARE selama run dibuat');
});
