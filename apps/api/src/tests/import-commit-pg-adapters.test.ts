/**
 * SRS-52 Fase B — perilaku adapter PostgreSQL yang dapat diperiksa tanpa database
 * (client palsu). Bukan bukti perilaku PostgreSQL; tes DB ada di
 * tests/integration/imports/import-commit.test.ts.
 */
import { describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import {
  PgBatchStore,
  PgCommitAuditWriter,
  PgCommitAuthorizer,
  PgCutoffLock,
  PgIdempotencyStore,
  PgUnitOfWork,
  TransactionRolledBackError,
  sourceRequiredPreviewReader,
  sourceRequiredReferenceReader,
  toAuditInput,
  toCommitResult,
} from '../modules/import-commit/commit-pg.adapters.js';
import {
  IdempotencyKeyTakenError,
  UnitOfWorkOutcomeUnknownError,
  UnitOfWorkUnavailableError,
  type LockedBatch,
} from '../modules/import-commit/commit-ports.js';
import { createAuditRecord } from '../modules/audit/audit-event.js';
import { ImportCommitError } from '../modules/import-commit/commit-errors.js';

const BATCH = '20000000-0000-4000-8000-000000000001';
const OTHER_BATCH = '20000000-0000-4000-8000-000000000002';
const ACTOR = '30000000-0000-4000-8000-000000000001';
const WAREHOUSE = '10000000-0000-4000-8000-000000000001';
const CUTOFF = '60000000-0000-4000-8000-000000000001';

type QueryFn = (text: string, values?: unknown[]) => Promise<{ rowCount: number; rows: Record<string, unknown>[]; command?: string }>;

function fakeClient(query: QueryFn) {
  const calls: string[] = [];
  const release = vi.fn();
  const client = {
    query: vi.fn(async (text: string, values?: unknown[]) => {
      calls.push(text.trim().split(/\s+/).slice(0, 2).join(' '));
      // Seperti driver pg: command tag default = kata pertama SQL, kecuali fake menimpanya.
      return { command: text.trim().split(/\s+/)[0].toUpperCase(), ...(await query(text, values)) };
    }),
    release,
  };
  return { client: client as unknown as pg.PoolClient, calls, release };
}

const ok = async () => ({ rowCount: 0, rows: [] });

function batch(overrides: Partial<LockedBatch> = {}): LockedBatch {
  return { id: BATCH, kind: 'COUNT', warehouse_id: WAREHOUSE, mode: 'UJI', state: 'VALIDATED', created_by: ACTOR, cutoff_id: null, ...overrides };
}

describe('PgUnitOfWork', () => {
  it('membuka READ COMMITTED, menjalankan work, lalu COMMIT dan melepas client normal', async () => {
    const { client, calls, release } = fakeClient(ok);
    const result = await new PgUnitOfWork({ connect: async () => client }).transaction(async () => 'hasil');
    expect(result).toBe('hasil');
    expect(calls).toEqual(['BEGIN ISOLATION', 'COMMIT']);
    expect(client.query).toHaveBeenCalledWith('BEGIN ISOLATION LEVEL READ COMMITTED');
    expect(release).toHaveBeenCalledWith(false);
  });

  it('ROLLBACK lalu melempar error yang sama bila work gagal', async () => {
    const { client, calls, release } = fakeClient(ok);
    const failure = new ImportCommitError('STATE_CONFLICT');
    await expect(new PgUnitOfWork({ connect: async () => client }).transaction(async () => { throw failure; })).rejects.toBe(failure);
    expect(calls).toEqual(['BEGIN ISOLATION', 'ROLLBACK']);
    expect(release).toHaveBeenCalledWith(false);
  });

  it('pool.connect gagal → UnitOfWorkUnavailableError tanpa pesan driver dan tanpa menjalankan work', async () => {
    const work = vi.fn();
    const pool = { connect: vi.fn(async () => { throw new Error('ECONNREFUSED password=rahasia'); }) };
    const error = await new PgUnitOfWork(pool).transaction(work).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnitOfWorkUnavailableError);
    expect(String((error as Error).message)).not.toContain('rahasia');
    expect((error as Error).cause).toBeUndefined();
    expect(work).not.toHaveBeenCalled();
  });

  it('membuang client bila ROLLBACK juga gagal', async () => {
    const { client, release } = fakeClient(async (text) => {
      if (text === 'ROLLBACK') throw Object.assign(new Error('driver detail'), { code: '08006' });
      return { rowCount: 0, rows: [] };
    });
    await expect(new PgUnitOfWork({ connect: async () => client }).transaction(async () => { throw new Error('x'); })).rejects.toThrow('x');
    expect(release).toHaveBeenCalledWith(true);
  });

  it('COMMIT yang gagal menjadi outcome unknown tanpa ROLLBACK dan tanpa pesan driver', async () => {
    const { client, calls, release } = fakeClient(async (text) => {
      if (text === 'COMMIT') throw Object.assign(new Error('connection terminated host=secret'), { code: '08006' });
      return { rowCount: 0, rows: [] };
    });
    const error = await new PgUnitOfWork({ connect: async () => client }).transaction(async () => 1).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnitOfWorkOutcomeUnknownError);
    expect(String((error as Error).message)).not.toContain('secret');
    expect((error as Error).cause).toBeUndefined();
    expect(calls).not.toContain('ROLLBACK');
    expect(release).toHaveBeenCalledWith(true);
  });

  it('COMMIT yang dijawab ROLLBACK (transaksi aborted) menjadi rollback pasti, bukan sukses atau unknown', async () => {
    const { client, calls, release } = fakeClient(async (text) => (
      text === 'COMMIT' ? { rowCount: 0, rows: [], command: 'ROLLBACK' } : { rowCount: 0, rows: [] }
    ));
    const error = await new PgUnitOfWork({ connect: async () => client }).transaction(async () => 'hasil').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TransactionRolledBackError);
    expect(error).not.toBeInstanceOf(UnitOfWorkOutcomeUnknownError);
    expect(calls).toEqual(['BEGIN ISOLATION', 'COMMIT']);
    expect(release).toHaveBeenCalledWith(false);
  });
});

describe('PgBatchStore', () => {
  it('mengunci batch FOR UPDATE dan memetakan status ke state', async () => {
    const { client } = fakeClient(async () => ({
      rowCount: 1,
      rows: [{ id: BATCH, kind: 'COUNT', warehouse_id: WAREHOUSE, mode: 'UJI', state: 'VALIDATED', created_by: ACTOR, cutoff_id: null }],
    }));
    await expect(new PgBatchStore().lockForUpdate(client, BATCH)).resolves.toEqual(batch());
    expect(String((client.query as ReturnType<typeof vi.fn>).mock.calls[0][0])).toContain('FOR UPDATE');
    expect(String((client.query as ReturnType<typeof vi.fn>).mock.calls[0][0])).toContain('cutoff_id');
  });

  it('membawa cutoff_id batch bila ada', async () => {
    const { client } = fakeClient(async () => ({
      rowCount: 1,
      rows: [{ id: BATCH, kind: 'COUNT', warehouse_id: WAREHOUSE, mode: 'UJI', state: 'VALIDATED', created_by: ACTOR, cutoff_id: CUTOFF }],
    }));
    await expect(new PgBatchStore().lockForUpdate(client, BATCH)).resolves.toEqual(batch({ cutoff_id: CUTOFF }));
  });

  it('mengembalikan null bila batch tidak ada', async () => {
    const { client } = fakeClient(ok);
    await expect(new PgBatchStore().lockForUpdate(client, BATCH)).resolves.toBeNull();
  });

  it('menolak bentuk baris yang tidak dikenal', async () => {
    const { client } = fakeClient(async () => ({ rowCount: 1, rows: [{ id: BATCH, kind: 'PHYSICAL_COUNT', warehouse_id: WAREHOUSE, mode: 'UJI', state: 'VALIDATED', created_by: null }] }));
    await expect(new PgBatchStore().lockForUpdate(client, BATCH)).rejects.toThrow('IMPORT_BATCH_SHAPE_INVALID');
  });

  it('UPDATE yang tidak mengenai tepat satu baris menjadi STATE_CONFLICT', async () => {
    const { client } = fakeClient(ok);
    await expect(new PgBatchStore().markCommitted(client, BATCH, new Date())).rejects.toMatchObject({ code: 'STATE_CONFLICT' });
    await expect(new PgBatchStore().markCancelled(client, BATCH, new Date())).rejects.toMatchObject({ code: 'STATE_CONFLICT' });
  });

  it('commit hanya dari VALIDATED, cancel dari STAGED atau VALIDATED', async () => {
    const { client } = fakeClient(async () => ({ rowCount: 1, rows: [] }));
    const store = new PgBatchStore();
    await store.markCommitted(client, BATCH, new Date());
    await store.markCancelled(client, BATCH, new Date());
    const calls = (client.query as ReturnType<typeof vi.fn>).mock.calls;
    expect(calls[0][1]).toEqual([BATCH, 'COMMITTED', expect.any(Date), ['VALIDATED']]);
    expect(calls[1][1]).toEqual([BATCH, 'CANCELLED', expect.any(Date), ['STAGED', 'VALIDATED']]);
  });
});

describe('PgCommitAuthorizer', () => {
  const actor = { actor_id: ACTOR, role: 'WAREHOUSE', warehouse_ids: [WAREHOUSE] };

  it('bukan pemilik → NOT_OWNER tanpa query, diperiksa sebelum role', async () => {
    const { client } = fakeClient(ok);
    const authorizer = new PgCommitAuthorizer();
    await expect(authorizer.authorize(client, actor, batch({ created_by: null }), 'import.commit')).resolves.toBe('NOT_OWNER');
    await expect(authorizer.authorize(client, actor, batch({ created_by: WAREHOUSE }), 'import.cancel')).resolves.toBe('NOT_OWNER');
    await expect(authorizer.authorize(client, { ...actor, role: 'ADMIN' }, batch({ created_by: WAREHOUSE }), 'import.commit')).resolves.toBe('NOT_OWNER');
    expect(client.query).not.toHaveBeenCalled();
  });

  it('pemilik dengan role tidak dikenal → SCOPE_DENIED tanpa query', async () => {
    const { client } = fakeClient(ok);
    await expect(new PgCommitAuthorizer().authorize(client, { ...actor, role: 'ADMIN' }, batch(), 'import.commit')).resolves.toBe('SCOPE_DENIED');
    expect(client.query).not.toHaveBeenCalled();
  });

  it('pemilik dengan kind milik role lain atau assignment tidak aktif → SCOPE_DENIED', async () => {
    const authorizer = new PgCommitAuthorizer();
    const { client } = fakeClient(ok);
    await expect(authorizer.authorize(client, { ...actor, role: 'PURCHASING' }, batch(), 'import.commit')).resolves.toBe('SCOPE_DENIED');
    await expect(authorizer.authorize(client, actor, batch(), 'import.cancel')).resolves.toBe('SCOPE_DENIED'); // rowCount 0
  });

  it('menerima pemilik dengan role dan assignment aktif', async () => {
    const { client } = fakeClient(async () => ({ rowCount: 1, rows: [{ id: ACTOR }] }));
    await expect(new PgCommitAuthorizer().authorize(client, actor, batch(), 'import.commit')).resolves.toBe('ALLOWED');
  });

  it('error driver tidak diubah menjadi penolakan diam-diam', async () => {
    const { client } = fakeClient(async () => { throw Object.assign(new Error('x'), { code: '40P01' }); });
    await expect(new PgCommitAuthorizer().authorize(client, actor, batch(), 'import.commit')).rejects.toMatchObject({ code: '40P01' });
  });
});

describe('PgCutoffLock (meniru assertLockedCutoff #77)', () => {
  const cutoffRow = (overrides: Record<string, unknown> = {}) => async () => ({
    rowCount: 1, rows: [{ warehouse_id: WAREHOUSE, mode: 'UJI', status: 'SIMULATED', ...overrides }],
  });

  it('batch tanpa cutoff_id dilewati tanpa query (keputusan PM 11 Des)', async () => {
    const { client } = fakeClient(ok);
    await expect(new PgCutoffLock().assertLocked(client, batch())).resolves.toBeUndefined();
    expect(client.query).not.toHaveBeenCalled();
  });

  it('cutoff UJI SIMULATED di gudang yang sama dikunci FOR SHARE dan diterima', async () => {
    const { client } = fakeClient(cutoffRow());
    await expect(new PgCutoffLock().assertLocked(client, batch({ cutoff_id: CUTOFF }))).resolves.toBeUndefined();
    const [text, values] = (client.query as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(String(text)).toContain('cutoff_contexts');
    expect(String(text)).toContain('FOR SHARE');
    expect(values).toEqual([CUTOFF]);
  });

  it.each([
    ['tidak ditemukan', ok],
    ['beda gudang', cutoffRow({ warehouse_id: '10000000-0000-4000-8000-000000000009' })],
    ['mode ACTUAL', cutoffRow({ mode: 'ACTUAL' })],
    ['status VERIFIED', cutoffRow({ status: 'VERIFIED' })],
    ['status null', cutoffRow({ status: null })],
  ])('cutoff %s → CUTOFF_UNVERIFIED 422', async (_label, query) => {
    const { client } = fakeClient(query);
    await expect(new PgCutoffLock().assertLocked(client, batch({ cutoff_id: CUTOFF })))
      .rejects.toMatchObject({ code: 'CUTOFF_UNVERIFIED', httpStatus: 422 });
  });

  it('error driver diteruskan apa adanya, tidak disamarkan', async () => {
    const { client } = fakeClient(async () => { throw Object.assign(new Error('x'), { code: '40P01' }); });
    await expect(new PgCutoffLock().assertLocked(client, batch({ cutoff_id: CUTOFF }))).rejects.toMatchObject({ code: '40P01' });
  });
});

describe('PgIdempotencyStore', () => {
  const scope = { actor_id: ACTOR, operation: 'import.commit' as const, idempotency_key: 'key-1' };
  const response = { batch_id: BATCH, state: 'COMMITTED' as const, committed_count: 2 };

  it('membaca record berdasarkan scope actor, operation, dan key', async () => {
    const { client } = fakeClient(async () => ({ rowCount: 1, rows: [{ request_hash: 'a'.repeat(64), batch_id: BATCH, response_payload: response }] }));
    await expect(new PgIdempotencyStore().find(client, scope)).resolves.toEqual({ request_hash: 'a'.repeat(64), batch_id: BATCH, response });
    expect((client.query as ReturnType<typeof vi.fn>).mock.calls[0][1]).toEqual([ACTOR, 'import.commit', 'key-1']);
  });

  it('record dengan respons rusak tidak dikembalikan sebagai replay', async () => {
    const { client } = fakeClient(async () => ({ rowCount: 1, rows: [{ request_hash: 'a'.repeat(64), batch_id: BATCH, response_payload: { state: 'COMMITTED' } }] }));
    await expect(new PgIdempotencyStore().find(client, scope)).rejects.toThrow('IDEMPOTENCY_RECORD_INVALID');
  });

  it('response_payload.batch_id berbeda dari kolom batch_id record → IDEMPOTENCY_RECORD_INVALID, bukan replay', async () => {
    const { client } = fakeClient(async () => ({
      rowCount: 1, rows: [{ request_hash: 'a'.repeat(64), batch_id: BATCH, response_payload: { ...response, batch_id: OTHER_BATCH } }],
    }));
    await expect(new PgIdempotencyStore().find(client, scope)).rejects.toThrow('IDEMPOTENCY_RECORD_INVALID');
  });

  it.each([
    ['batch_id hilang', { state: 'COMMITTED', committed_count: 2 }],
    ['batch_id bukan string', { batch_id: 1, state: 'COMMITTED', committed_count: 2 }],
    ['field tambahan (additionalProperties: false)', { batch_id: BATCH, state: 'COMMITTED', committed_count: 2, extra: true }],
    ['state bukan COMMITTED', { batch_id: BATCH, state: 'CANCELLED', committed_count: 2 }],
    ['committed_count negatif', { batch_id: BATCH, state: 'COMMITTED', committed_count: -1 }],
    ['committed_count pecahan', { batch_id: BATCH, state: 'COMMITTED', committed_count: 1.5 }],
    ['committed_count string', { batch_id: BATCH, state: 'COMMITTED', committed_count: '2' }],
    ['array', [BATCH]],
    ['null', null],
  ])('toCommitResult menolak payload: %s', (_label, payload) => {
    expect(() => toCommitResult(payload, BATCH)).toThrow('IDEMPOTENCY_RECORD_INVALID');
  });

  it('toCommitResult membandingkan batch_id persis (beda huruf besar/kecil ditolak)', () => {
    const lower = 'abcdef00-0000-4000-8000-00000000000a';
    expect(() => toCommitResult({ batch_id: lower.toUpperCase(), state: 'COMMITTED', committed_count: 2 }, lower)).toThrow('IDEMPOTENCY_RECORD_INVALID');
  });

  it('toCommitResult menerima payload yang tepat dan mengembalikan salinan bersih', () => {
    expect(toCommitResult({ committed_count: 0, state: 'COMMITTED', batch_id: BATCH }, BATCH)).toEqual({ batch_id: BATCH, state: 'COMMITTED', committed_count: 0 });
  });

  it('insertSucceeded menolak record yang response.batch_id-nya berbeda tanpa mengirim INSERT', async () => {
    const { client } = fakeClient(ok);
    const record = { ...scope, request_hash: 'a'.repeat(64), batch_id: BATCH, response: { ...response, batch_id: OTHER_BATCH }, expires_at: new Date() };
    await expect(new PgIdempotencyStore().insertSucceeded(client, record)).rejects.toThrow('IDEMPOTENCY_RECORD_INVALID');
    expect(client.query).not.toHaveBeenCalled();
  });

  it.each(['idempotency_records_idempotency_key_key', 'uq_srs52_idempotency_scope',
    'uq_idempotency_actor_action_key', 'idx_idempotency_actor_action_key_partial'])(
    '23505 pada %s dipetakan ke IdempotencyKeyTakenError',
    async (constraint) => {
      const { client } = fakeClient(async () => { throw Object.assign(new Error('duplicate key detail'), { code: '23505', constraint }); });
      const record = { ...scope, request_hash: 'a'.repeat(64), batch_id: BATCH, response, expires_at: new Date() };
      await expect(new PgIdempotencyStore().insertSucceeded(client, record)).rejects.toBeInstanceOf(IdempotencyKeyTakenError);
    },
  );

  it('SQLSTATE selain 23505 pada constraint idempotency #77 tidak dipetakan', async () => {
    const { client } = fakeClient(async () => { throw Object.assign(new Error('x'), { code: '23503', constraint: 'uq_idempotency_actor_action_key' }); });
    const record = { ...scope, request_hash: 'a'.repeat(64), batch_id: BATCH, response, expires_at: new Date() };
    await expect(new PgIdempotencyStore().insertSucceeded(client, record)).rejects.not.toBeInstanceOf(IdempotencyKeyTakenError);
  });

  it('23505 pada constraint lain tidak disamarkan sebagai konflik idempotency', async () => {
    const { client } = fakeClient(async () => { throw Object.assign(new Error('x'), { code: '23505', constraint: 'lain' }); });
    const record = { ...scope, request_hash: 'a'.repeat(64), batch_id: BATCH, response, expires_at: new Date() };
    await expect(new PgIdempotencyStore().insertSucceeded(client, record)).rejects.not.toBeInstanceOf(IdempotencyKeyTakenError);
  });
});

describe('PgCommitAuditWriter', () => {
  const event = {
    action: 'import.commit' as const,
    outcome: 'SUCCESS' as const,
    correlation_id: '50000000-0000-4000-8000-000000000001',
    actor_id: ACTOR,
    batch_id: BATCH,
    warehouse_id: WAREHOUSE,
    mode: 'UJI' as const,
    context_safe: { kind: 'COUNT' as const, committed_count: 3 },
  };

  it('committed_count TIDAK dipetakan ke row_count (makna berbeda) dan event tetap lolos allowlist #22', () => {
    const input = toAuditInput(event);
    expect(input.context_safe).toEqual({ kind: 'COUNT' });
    expect(input.context_safe).not.toHaveProperty('row_count');
    expect(() => createAuditRecord(input)).not.toThrow();
    expect(toAuditInput({ ...event, context_safe: { reason_code: 'USER_CANCELLED' } }).context_safe).toEqual({ reason_code: 'USER_CANCELLED' });
  });

  it.each(['TRANSACTION_FAILED', 'ACCESS_DENIED', 'USER_CANCELLED', 'SOURCE_REQUIRED', 'DATABASE_UNAVAILABLE', 'CUTOFF_UNVERIFIED',
    'IDEMPOTENCY_CONFLICT', 'PREVIEW_CHANGED', 'PREVIEW_EXPIRED', 'STATE_CONFLICT', 'WARNING_ACKNOWLEDGEMENT_OPEN', 'MODE_NOT_ENABLED'] as const)(
    'reason_code %s yang dipakai SRS-52 ada di allowlist #22',
    (reasonCode) => {
      const input = toAuditInput({ ...event, outcome: 'FAILURE', context_safe: { reason_code: reasonCode } });
      expect(() => createAuditRecord(input)).not.toThrow();
    },
  );

  it('event FAILURE tanpa reason_code tetap lolos allowlist #22', () => {
    expect(() => createAuditRecord(toAuditInput({ ...event, outcome: 'FAILURE', context_safe: {} }))).not.toThrow();
  });

  it('menulis audit di client transaksi yang sama', async () => {
    const { client } = fakeClient(ok);
    await new PgCommitAuditWriter({ recordOutcome: vi.fn() }).appendInTransaction(client, event);
    expect(String((client.query as ReturnType<typeof vi.fn>).mock.calls[0][0])).toContain('INSERT INTO audit_events');
  });

  it('audit setelah rollback memakai recordOutcome (koneksi baru)', async () => {
    const recordOutcome = vi.fn(async () => true);
    await new PgCommitAuditWriter({ recordOutcome }).recordAfterRollback({ ...event, outcome: 'FAILURE', context_safe: { reason_code: 'TRANSACTION_FAILED' } });
    expect(recordOutcome).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'FAILURE', context_safe: { reason_code: 'TRANSACTION_FAILED' } }));
  });
});

describe('reader fail-closed', () => {
  it('preview dan reference revision tanpa sumber menolak dengan SOURCE_REQUIRED', async () => {
    const { client } = fakeClient(ok);
    const actor = { actor_id: ACTOR, role: 'WAREHOUSE', warehouse_ids: [WAREHOUSE] };
    await expect(sourceRequiredPreviewReader.read(client, actor, batch())).rejects.toMatchObject({ code: 'SOURCE_REQUIRED' });
    await expect(sourceRequiredReferenceReader.current(client, batch())).rejects.toMatchObject({ code: 'SOURCE_REQUIRED' });
  });
});
