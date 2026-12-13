/**
 * SRS-30: konteks, retry, dan versi run pada POST /inventory/reconciliations (develop).
 *
 * Tes ini memakai fake pool dan fake client transaksi yang didefinisikan lokal di file ini.
 * Fake menyimpan state "committed" dan delta transaksi terpisah: COMMIT menambahkan delta,
 * ROLLBACK membuangnya, dan advisory lock dimodelkan sebagai mutex. Fake mengenali query lewat potongan SQL route
 * yang berlaku sekarang, jadi tes ini membuktikan perilaku route terhadap fake, bukan
 * terhadap PostgreSQL. Bukti database nyata tetap memerlukan tes integrasi PostgreSQL.
 *
 * Kode ACTUAL mengikuti PMD-05 (422 MODE_NOT_ENABLED). D-05 (Jira SRS-38 komentar 10153
 * butir 4) diuji dengan identitas run sementara (stock_snapshot_id, count_session_id,
 * rule_version); D-06 sementara (kunci cakupan latest + clock_timestamp()) dan FOR SHARE juga
 * diuji di sini sebagai keputusan sementara.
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
interface RunRow { id: string; created_seq: number; stock_snapshot_id: string; count_session_id: string; created_by: string; rule_version: string }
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

/**
 * Fake lokal: hanya mengenali query yang dipakai route POST /inventory/reconciliations.
 *
 * Model transaksi meniru READ COMMITTED secukupnya: perubahan transaksi disimpan sebagai
 * delta, setiap query baca melihat state committed terbaru ditambah delta transaksinya
 * sendiri, dan COMMIT menambahkan delta ke state committed. pg_advisory_xact_lock dimodelkan
 * sebagai mutex per kunci yang baru dilepas saat COMMIT atau ROLLBACK.
 */
class FakeReconciliationDb {
  committed: State = emptyState();
  snapshots = new Map<string, SourceRow>();
  sessions = new Map<string, SourceRow>();
  stockLines = new Map<string, StockLine[]>();
  countLines = new Map<string, CountLine[]>();
  fault: Fault = null;
  rollbacks = 0;
  /** Bila diisi, query stock_lines menunggu sampai sejumlah transaksi sampai di titik ini. */
  stockLinesBarrier: { expected: number; arrived: number; release: (() => void)[] } | null = null;
  /** Log semua query client beserta label request (Idempotency-Key) untuk memeriksa urutan kunci. */
  queryLog: { label: string; text: string; params: unknown[] }[] = [];
  /** Urutan run yang benar-benar commit. */
  commitLog: string[] = [];
  /** Hook untuk menahan query tertentu dari request tertentu (simulasi interleaving). */
  pause: ((label: string, text: string) => Promise<void>) | null = null;
  private runCounter = 0;
  /**
   * Jam logis. clock_timestamp() memberi nilai saat INSERT; tanpa itu (default now()) nilai
   * created_at sama dengan saat BEGIN, seperti PostgreSQL.
   */
  private tick = 0;
  private locks = new Map<string, Promise<void>>();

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

  seedRun(row: Omit<RunRow, 'id' | 'created_seq'>): RunRow {
    this.runCounter += 1;
    this.tick += 1;
    const run = { id: `90000000-0000-4000-8000-${String(this.runCounter).padStart(12, '0')}`, created_seq: this.tick, ...row };
    this.committed.runs.push(run);
    return run;
  }

  private async waitAtStockLinesBarrier(): Promise<void> {
    const barrier = this.stockLinesBarrier;
    if (!barrier) return;
    barrier.arrived += 1;
    if (barrier.arrived >= barrier.expected) {
      barrier.release.splice(0).forEach((release) => release());
      return;
    }
    await new Promise<void>((resolve) => barrier.release.push(resolve));
  }

  private client() {
    let tx: State | null = null;
    let txStartTick = 0;
    let label = '';
    const held: (() => void)[] = [];
    const delta = (): State => {
      if (!tx) throw new Error('Fake hanya menerima perubahan di dalam transaksi.');
      return tx;
    };
    const read = <K extends keyof State>(table: K): State[K] =>
      [...this.committed[table], ...(tx?.[table] ?? [])] as State[K];
    const releaseLocks = () => held.splice(0).forEach((release) => release());
    return {
      release: () => undefined,
      query: async (sql: string, params: unknown[] = []) => {
        const text = sql.trim();
        const keyLock = /^reconciliation\.create:[^:]+:(.+)$/.exec(String(params[0] ?? ''));
        if (text.includes('pg_advisory_xact_lock') && keyLock) label = keyLock[1] ?? '';
        this.queryLog.push({ label, text, params });
        if (this.pause) await this.pause(label, text);
        if (text === 'BEGIN') {
          tx = emptyState();
          this.tick += 1;
          txStartTick = this.tick;
          return { rows: [] };
        }
        if (text === 'COMMIT') {
          if (tx) {
            this.commitLog.push(...tx.runs.map((run) => run.id));
            this.committed.runs.push(...tx.runs);
            this.committed.lines.push(...tx.lines);
            this.committed.keys.push(...tx.keys);
            this.committed.audit.push(...tx.audit);
          }
          tx = null;
          releaseLocks();
          return { rows: [] };
        }
        if (text === 'ROLLBACK') {
          this.rollbacks += 1;
          tx = null;
          releaseLocks();
          return { rows: [] };
        }
        if (text.includes('pg_advisory_xact_lock')) {
          const key = String(params[0]);
          while (this.locks.has(key)) await this.locks.get(key);
          let release!: () => void;
          this.locks.set(key, new Promise<void>((resolve) => { release = resolve; }));
          held.push(() => { this.locks.delete(key); release(); });
          return { rows: [] };
        }
        if (text.includes('FROM idempotency_records')) {
          const row = read('keys').find((key) => key.actor_id === params[0] && key.idempotency_key === params[1]);
          return { rows: row ? [{ status: row.status, response_payload: row.response_payload }] : [] };
        }
        if (text.includes('INSERT INTO idempotency_records')) {
          delta().keys.push({
            idempotency_key: String(params[0]), actor_id: String(params[1]), status: 'IN_PROGRESS', response_payload: null,
          });
          return { rows: [], rowCount: 1 };
        }
        if (text.includes('UPDATE idempotency_records')) {
          // Route hanya memperbarui key yang dibuat di transaksi yang sama.
          const row = delta().keys.find((key) => key.actor_id === params[0] && key.idempotency_key === params[1]);
          if (row) {
            row.status = 'COMPLETED';
            row.response_payload = JSON.parse(String(params[2])) as Record<string, unknown>;
          }
          return { rows: [], rowCount: row ? 1 : 0 };
        }
        if (text.includes('FOR SHARE')) {
          const table = text.includes('FROM stock_snapshots') ? this.snapshots : this.sessions;
          return { rows: table.has(String(params[0])) ? [{ id: params[0] }] : [], rowCount: table.has(String(params[0])) ? 1 : 0 };
        }
        if (text.includes('FROM stock_snapshots')) {
          const row = this.snapshots.get(String(params[0]));
          return { rows: row ? [row] : [] };
        }
        if (text.includes('FROM count_sessions')) {
          const row = this.sessions.get(String(params[0]));
          return { rows: row ? [row] : [] };
        }
        if (text.includes('FROM stock_lines')) {
          await this.waitAtStockLinesBarrier();
          return { rows: this.stockLines.get(String(params[0])) ?? [] };
        }
        if (text.includes('FROM count_lines')) return { rows: this.countLines.get(String(params[0])) ?? [] };
        if (text.includes('FROM reconciliation_runs')) {
          const rows = read('runs')
            .filter((run) => run.stock_snapshot_id === params[0] && run.count_session_id === params[1]
              && run.rule_version === params[2])
            .sort((a, b) => a.created_seq - b.created_seq || a.id.localeCompare(b.id))
            .slice(0, 1)
            .map((run) => ({ id: run.id }));
          return { rows };
        }
        if (text.includes('INSERT INTO reconciliation_runs')) {
          this.runCounter += 1;
          const id = `90000000-0000-4000-8000-${String(this.runCounter).padStart(12, '0')}`;
          delta().runs.push({
            id,
            created_seq: text.includes('clock_timestamp()') ? (this.tick += 1) : txStartTick,
            stock_snapshot_id: String(params[0]),
            count_session_id: String(params[1]),
            created_by: String(params[2]),
            rule_version: String(params[3]),
          });
          return { rows: [{ id }] };
        }
        if (text.includes('INSERT INTO reconciliation_lines')) {
          delta().lines.push({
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
          delta().audit.push({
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

describe('SRS-30 POST /inventory/reconciliations: reuse run D-05 (keputusan sementara)', () => {
  it('key berbeda dengan input identik mengembalikan 200 reused tanpa run baru', async () => {
    const app = buildApp();
    const first = await createRun(app, VALID_BODY, KEY_1);
    const linesBefore = structuredClone(db.committed.lines);

    const second = await createRun(app, VALID_BODY, KEY_2);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.data).toEqual({
      run_id: first.body.data.run_id,
      rule_version: RECONCILIATION_RULE_VERSION,
      reused: true,
    });
    expect(second.body.meta.correlation_id).toEqual(expect.any(String));
    expect(db.committed.runs).toHaveLength(1);
    expect(db.committed.lines).toEqual(linesBefore);
    expect(db.committed.keys).toEqual([
      expect.objectContaining({ idempotency_key: KEY_1, status: 'COMPLETED' }),
      expect.objectContaining({
        idempotency_key: KEY_2,
        status: 'COMPLETED',
        response_payload: {
          run_id: first.body.data.run_id,
          rule_version: RECONCILIATION_RULE_VERSION,
          stock_snapshot_id: SNAPSHOT,
          count_session_id: SESSION,
        },
      }),
    ]);
    expect(db.committed.audit.at(-1)).toEqual({
      action: 'reconciliation.create',
      outcome: 'SUCCESS',
      context_safe: { warehouse_id: WAREHOUSE, mode: 'UJI', run_id: first.body.data.run_id, reused: true },
    });
  });

  it('replay key yang dipakai untuk reuse tetap konsisten menunjuk run yang sama', async () => {
    const app = buildApp();
    const first = await createRun(app, VALID_BODY, KEY_1);
    await createRun(app, VALID_BODY, KEY_2);

    const replay = await createRun(app, VALID_BODY, KEY_2);

    expect(replay.status).toBe(200);
    expect(replay.body.data).toEqual({
      run_id: first.body.data.run_id,
      rule_version: RECONCILIATION_RULE_VERSION,
      replayed: true,
    });
    expect(db.committed.runs).toHaveLength(1);
    expect(db.committed.keys).toHaveLength(2);
  });

  it('run lama dengan rule_version berbeda tidak dipakai ulang; run baru dibuat', async () => {
    const oldRun = db.seedRun({
      stock_snapshot_id: SNAPSHOT, count_session_id: SESSION, created_by: ACTOR, rule_version: 'uji-rule-lama',
    });
    const oldRunCopy = structuredClone(oldRun);

    const response = await createRun(buildApp(), VALID_BODY, KEY_1);

    expect(response.status).toBe(201);
    expect(response.body.data.run_id).not.toBe(oldRun.id);
    expect(response.body.data.rule_version).toBe(RECONCILIATION_RULE_VERSION);
    expect(db.committed.runs).toHaveLength(2);
    expect(db.committed.runs[0]).toEqual(oldRunCopy);
  });

  it('dua run identik lama: reuse memilih yang paling awal (created_at, id)', async () => {
    const earliest = db.seedRun({
      stock_snapshot_id: SNAPSHOT, count_session_id: SESSION, created_by: ACTOR, rule_version: RECONCILIATION_RULE_VERSION,
    });
    db.seedRun({
      stock_snapshot_id: SNAPSHOT, count_session_id: SESSION, created_by: ACTOR, rule_version: RECONCILIATION_RULE_VERSION,
    });

    const response = await createRun(buildApp(), VALID_BODY, KEY_1);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ run_id: earliest.id, reused: true });
    expect(db.committed.runs).toHaveLength(2);
  });

  it('konkurensi: dua request bersamaan dengan key berbeda dan input identik menghasilkan satu run', async () => {
    // Kedua transaksi ditahan di query stock_lines sampai keduanya tiba, sehingga keduanya
    // sudah lewat lock per key sebelum salah satu membuat run.
    db.stockLinesBarrier = { expected: 2, arrived: 0, release: [] };
    const app = buildApp();

    const responses = await Promise.all([
      createRun(app, VALID_BODY, KEY_1),
      createRun(app, VALID_BODY, KEY_2),
    ]);

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([200, 201]);
    expect(new Set(responses.map((response) => response.body.data.run_id)).size).toBe(1);
    expect(db.committed.runs).toHaveLength(1);
    expect(db.committed.keys.map((key) => key.status)).toEqual(['COMPLETED', 'COMPLETED']);
  });
});

/*
 * D-06 dan FOR SHARE (keputusan sementara, menunggu review). Cakupan latest mengikuti
 * latest-run.ts: (warehouse_id, mode, cutoff_id, rule_version). Fake memodelkan created_at
 * sebagai jam logis: clock_timestamp() memberi nilai saat INSERT, default now() memberi
 * nilai saat BEGIN. Bukti PostgreSQL ada di reconciliation-reuse-run.postgres.test.ts.
 */
describe('SRS-30 POST /inventory/reconciliations: D-06 sementara dan FOR SHARE', () => {
  const lockKind = (text: string, params: unknown[]) => {
    if (text.includes('pg_advisory_xact_lock')) return `lock:${String(params[0]).split(':')[0]}`;
    if (text.includes('FOR SHARE')) return `share:${text.includes('stock_snapshots') ? 'stock_snapshots' : 'count_sessions'}:${String(params[0])}`;
    if (text.includes('INSERT INTO reconciliation_runs')) return text.includes('clock_timestamp()') ? 'insert:clock_timestamp' : 'insert:default';
    return null;
  };
  const lockSequence = (label: string) => db.queryLog
    .filter((entry) => entry.label === label)
    .map((entry) => lockKind(entry.text, entry.params))
    .filter((kind): kind is string => kind !== null);
  const createdOrder = () => [...db.committed.runs].sort((a, b) => a.created_seq - b.created_seq).map((run) => run.id);
  const SECOND_SESSION_BODY = { stock_snapshot_id: SNAPSHOT, count_session_id: SESSION_B };
  const addSecondSessionSameScope = () => {
    db.sessions.set(SESSION_B, source({ id: SESSION_B, kind: 'COUNT' }));
    db.countLines.set(SESSION_B, [
      { id: 'count-line-a2', material_id: MATERIAL_A, uom: 'KG', is_counted: true, physical_quantity: '10.000000' },
    ]);
  };

  it('urutan kunci: key, identitas, cakupan latest, lalu FOR SHARE snapshot dan sesi, baru INSERT dengan clock_timestamp()', async () => {
    const response = await createRun(buildApp(), VALID_BODY, KEY_1);

    expect(response.status).toBe(201);
    expect(lockSequence(KEY_1)).toEqual([
      'lock:reconciliation.create',
      'lock:reconciliation.run-identity',
      'lock:reconciliation.latest-scope',
      `share:stock_snapshots:${SNAPSHOT}`,
      `share:count_sessions:${SESSION}`,
      'insert:clock_timestamp',
    ]);
    const scopeLock = db.queryLog.find((entry) => String(entry.params[0]).startsWith('reconciliation.latest-scope'));
    expect(scopeLock?.params[0]).toBe(`reconciliation.latest-scope:${WAREHOUSE}:UJI:${CUTOFF}:${RECONCILIATION_RULE_VERSION}`);
  });

  it('jalur reuse D-05 tidak mengambil kunci cakupan dan tidak mengunci baris sumber', async () => {
    const app = buildApp();
    await createRun(app, VALID_BODY, KEY_1);

    const reused = await createRun(app, VALID_BODY, KEY_2);

    expect(reused.status).toBe(200);
    expect(lockSequence(KEY_2)).toEqual(['lock:reconciliation.create', 'lock:reconciliation.run-identity']);
  });

  it('sesi hitung hilang sebelum FOR SHARE: 409 STATE_CONFLICT tanpa run dan tanpa key', async () => {
    db.pause = async (_label, text) => {
      if (text.includes('pg_advisory_xact_lock') && db.queryLog.at(-1)?.params[0]?.toString().startsWith('reconciliation.latest-scope')) {
        db.sessions.delete(SESSION);
      }
    };

    const response = await createRun(buildApp(), VALID_BODY, KEY_1);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('STATE_CONFLICT');
    expect(db.committed.runs).toHaveLength(0);
    expect(db.committed.keys).toHaveLength(0);
  });

  it('D-06: request kedua di cakupan sama menunggu run pertama commit; urutan created_at sama dengan urutan commit', async () => {
    addSecondSessionSameScope();
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve; });
    let firstAtCommit!: () => void;
    const firstReachedCommit = new Promise<void>((resolve) => { firstAtCommit = resolve; });
    db.pause = async (label, text) => {
      if (label === KEY_1 && text === 'COMMIT') {
        firstAtCommit();
        await firstGate;
      }
    };
    const app = buildApp();

    const first = createRun(app, VALID_BODY, KEY_1).then((response) => response);
    await firstReachedCommit;
    const second = createRun(app, SECOND_SESSION_BODY, KEY_2).then((response) => response);
    await new Promise((resolve) => setTimeout(resolve, 30));
    releaseFirst();
    const responses = await Promise.all([first, second]);

    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    expect(db.commitLog).toEqual([responses[0].body.data.run_id, responses[1].body.data.run_id]);
    expect(createdOrder()).toEqual(db.commitLog);
  });

  it('D-06: transaksi yang mulai lebih awal tetapi commit belakangan mendapat created_at lebih akhir', async () => {
    addSecondSessionSameScope();
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve; });
    let firstAtScope!: () => void;
    const firstReachedScope = new Promise<void>((resolve) => { firstAtScope = resolve; });
    db.pause = async (label, text) => {
      const last = db.queryLog.at(-1);
      if (label === KEY_1 && text.includes('pg_advisory_xact_lock')
        && String(last?.params[0]).startsWith('reconciliation.latest-scope')) {
        firstAtScope();
        await firstGate;
      }
    };
    const app = buildApp();

    const first = createRun(app, VALID_BODY, KEY_1).then((response) => response);
    await firstReachedScope;
    const second = await createRun(app, SECOND_SESSION_BODY, KEY_2);
    releaseFirst();
    const firstResponse = await first;

    expect([firstResponse.status, second.status]).toEqual([201, 201]);
    expect(db.commitLog).toEqual([second.body.data.run_id, firstResponse.body.data.run_id]);
    expect(createdOrder()).toEqual(db.commitLog);
  });
});
