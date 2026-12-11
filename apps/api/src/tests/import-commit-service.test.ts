import { inspect } from 'node:util';
import { beforeEach, describe, expect, it } from 'vitest';
import { isImportCommitError } from '../modules/import-commit/commit-errors.js';
import { CancelService, CommitService, auditReasonFor, reasonContext, type CommitCommand } from '../modules/import-commit/commit.service.js';
import { createAuditRecord } from '../modules/audit/audit-event.js';
import { ImportCommitError, type ImportCommitErrorCode } from '../modules/import-commit/commit-errors.js';
import { UnitOfWorkUnavailableError } from '../modules/import-commit/commit-ports.js';
import {
  FAULT_STEPS,
  FakeClock,
  FakeImportDatabase,
  PRIVATE_SENTINEL,
  RecordingLogger,
  UJI_ACTOR,
  UJI_BATCH_ID,
  UJI_BATCH_ID_2,
  UJI_CORRELATION,
  ujiBatch,
  ujiPreview,
  type FakeTx,
} from './fakes/import-commit-fakes.js';

const RETENTION_MS = 24 * 60 * 60 * 1000; // nilai tes saja; retensi final menunggu keputusan Adam
let db: FakeImportDatabase;
let clock: FakeClock;
let logger: RecordingLogger;

function commitService(): CommitService<FakeTx> {
  return new CommitService<FakeTx>({
    unitOfWork: db.unitOfWork, batches: db.batches, authorizer: db.authorizer, previews: db.previews,
    references: db.references, cutoffs: db.cutoffs, writers: [db.writer('COUNT')], idempotency: db.idempotency, audit: db.audit,
    clock, logger,
  }, { idempotencyRetentionMs: RETENTION_MS });
}

function cancelService(): CancelService<FakeTx> {
  return new CancelService<FakeTx>({
    unitOfWork: db.unitOfWork, batches: db.batches, authorizer: db.authorizer, audit: db.audit, clock, logger,
  });
}

function command(overrides: Partial<CommitCommand> = {}): CommitCommand {
  return {
    actor: UJI_ACTOR,
    batch_id: UJI_BATCH_ID,
    idempotency_key: 'uji-key-1',
    correlation_id: UJI_CORRELATION,
    body: { preview_fingerprint: 'UJI-fingerprint-1', acknowledged_warnings: [] },
    ...overrides,
  };
}

async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'NONE';
  } catch (error) {
    return isImportCommitError(error) ? error.code : `NON_DOMAIN:${String((error as Error)?.name)}`;
  }
}

function committedBatchState(id = UJI_BATCH_ID) {
  return db.committed.batches.get(id)?.state;
}

function expectNoPartialCommit() {
  expect(db.committed.domainRows).toHaveLength(0);
  expect(db.committed.idempotency.size).toBe(0);
  expect(db.committed.auditInTx.filter((event) => event.outcome === 'SUCCESS')).toHaveLength(0);
  expect(committedBatchState()).toBe('VALIDATED');
}

function expectSafeLogs() {
  for (const entry of logger.entries) {
    expect(Object.keys(entry as object).sort()).toEqual(['code', 'correlation_id']);
    expect(JSON.stringify(entry)).not.toContain('PRIVATE');
  }
}

beforeEach(() => {
  db = new FakeImportDatabase();
  db.addBatch(ujiBatch());
  db.preview = ujiPreview();
  clock = new FakeClock(new Date('2026-11-25T10:00:00+07:00'));
  logger = new RecordingLogger();
});

describe('SRS-52 commit: jalur sukses dan replay', () => {
  it('commit menulis domain, audit SUCCESS, state COMMITTED, dan record idempotency dalam satu transaksi', async () => {
    const result = await commitService().commit(command());
    expect(result).toEqual({ batch_id: UJI_BATCH_ID, state: 'COMMITTED', committed_count: 3 });
    expect(db.committed.domainRows).toEqual([{ batch_id: UJI_BATCH_ID, kind: 'COUNT', count: 3 }]);
    expect(committedBatchState()).toBe('COMMITTED');
    expect(db.committed.auditInTx.map((event) => [event.action, event.outcome])).toEqual([['import.commit', 'SUCCESS']]);
    const [record] = [...db.committed.idempotency.values()];
    expect(record.request_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(record.expires_at.getTime() - clock.current.getTime()).toBe(RETENTION_MS);
    expect(db.auditAfterRollback).toHaveLength(0);
    expect(db.calls).toEqual(['batch.lock', 'idempotency.find', 'authorize', 'preview.read', 'reference.current',
      'cutoff.lock', 'domain.write', 'audit.append', 'batch.mark', 'idempotency.insert']);
  });

  it('key sama + body sama mengembalikan respons lama tanpa menulis domain atau audit kedua', async () => {
    const service = commitService();
    const first = await service.commit(command());
    const second = await service.commit(command());
    expect(second).toEqual(first);
    expect(db.writerCalls).toBe(1);
    expect(db.committed.auditInTx).toHaveLength(1);
  });

  it('replay identik berulang tidak membuat business SUCCESS kedua maupun audit FAILURE', async () => {
    const service = commitService();
    await service.commit(command());
    await service.commit(command());
    await service.commit(command());
    expect(db.committed.auditInTx.filter((event) => event.action === 'import.commit' && event.outcome === 'SUCCESS')).toHaveLength(1);
    expect(db.auditAfterRollback).toHaveLength(0);
    expect(db.committed.domainRows).toHaveLength(1);
  });

  it.each([
    ['response.batch_id', (record: { batch_id: string; response: { batch_id: string } }) => { record.response.batch_id = UJI_BATCH_ID_2; }],
    ['kolom batch_id record', (record: { batch_id: string; response: { batch_id: string } }) => { record.batch_id = UJI_BATCH_ID_2; }],
  ])('record idempotency dengan %s milik batch lain tidak dikembalikan sebagai replay (fail-closed)', async (_label, corrupt) => {
    const service = commitService();
    await service.commit(command());
    const [record] = [...db.committed.idempotency.values()];
    corrupt(record);
    expect(await errorCode(service.commit(command()))).toBe('TRANSACTION_FAILED');
    expect(db.writerCalls).toBe(1);
    expect(db.auditAfterRollback.map((event) => [event.outcome, event.context_safe])).toEqual([['FAILURE', { reason_code: 'TRANSACTION_FAILED' }]]);
    expectSafeLogs();
  });

  it('replay tetap dikembalikan setelah preview kedaluwarsa atau berubah', async () => {
    const service = commitService();
    const first = await service.commit(command());
    clock.current = new Date('2026-11-26T10:00:00+07:00');
    db.preview = null;
    db.referenceRevision = 'REF-UJI-2';
    expect(await service.commit(command())).toEqual(first);
  });

  it('replay tetap memerlukan otorisasi ulang', async () => {
    const service = commitService();
    await service.commit(command());
    db.authorizeDecision = 'SCOPE_DENIED';
    expect(await errorCode(service.commit(command()))).toBe('FORBIDDEN');
  });
});

describe('SRS-52 commit: konflik idempotency', () => {
  it('key sama + body beda → IDEMPOTENCY_CONFLICT tanpa menulis domain', async () => {
    const service = commitService();
    await service.commit(command());
    const code = await errorCode(service.commit(command({ body: { preview_fingerprint: 'UJI-fingerprint-2', acknowledged_warnings: [] } })));
    expect(code).toBe('IDEMPOTENCY_CONFLICT');
    expect(db.writerCalls).toBe(1);
    // Kode bisnis SRS-52 masuk allowlist (PM 11 Des): reason_code persis, bukan TRANSACTION_FAILED.
    expect(db.auditAfterRollback.map((event) => [event.outcome, event.context_safe])).toEqual([['FAILURE', { reason_code: 'IDEMPOTENCY_CONFLICT' }]]);
  });

  it('key sama untuk batch lain → IDEMPOTENCY_CONFLICT (hash mengikat batch)', async () => {
    const service = commitService();
    await service.commit(command());
    db.addBatch(ujiBatch({ id: UJI_BATCH_ID_2 }));
    expect(await errorCode(service.commit(command({ batch_id: UJI_BATCH_ID_2 })))).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('unique (actor, operation, key) yang terlanjur dipakai saat insert → IDEMPOTENCY_CONFLICT dan rollback', async () => {
    db.idempotencyTakenOnInsert = true;
    expect(await errorCode(commitService().commit(command()))).toBe('IDEMPOTENCY_CONFLICT');
    expectNoPartialCommit();
  });
});

describe('SRS-52 commit: state, preview, expiry, referensi, warning', () => {
  it.each(['COMMITTED', 'CANCELLED', 'STAGED', 'UNKNOWN_STATE'])('batch %s dengan key baru → STATE_CONFLICT', async (state) => {
    db.addBatch(ujiBatch({ state }));
    expect(await errorCode(commitService().commit(command({ idempotency_key: 'uji-key-baru' })))).toBe('STATE_CONFLICT');
    expect(db.writerCalls).toBe(0);
  });

  it('preview_state INVALID (DB tetap VALIDATED) → STATE_CONFLICT 409 sebelum preview dibaca', async () => {
    db.addBatch(ujiBatch({ preview_state: 'INVALID' }));
    await expect(commitService().commit(command())).rejects.toMatchObject({ code: 'STATE_CONFLICT', httpStatus: 409 });
    expect(db.calls).not.toContain('preview.read');
    expectNoPartialCommit();
    expect(db.auditAfterRollback.map((event) => event.outcome)).toEqual(['FAILURE']);
  });

  it.each(['VALID', null] as const)('preview_state %s tidak menghalangi commit', async (previewState) => {
    db.addBatch(ujiBatch({ preview_state: previewState }));
    expect(await errorCode(commitService().commit(command()))).toBe('NONE');
  });

  it('PREVIEW_EXPIRED membawa HTTP 410', async () => {
    clock.current = new Date(db.preview!.expires_at.getTime());
    await expect(commitService().commit(command())).rejects.toMatchObject({ code: 'PREVIEW_EXPIRED', httpStatus: 410 });
  });

  it('jam server tepat expires_at → PREVIEW_EXPIRED; 1 ms sebelumnya masih boleh', async () => {
    clock.current = new Date(db.preview!.expires_at.getTime());
    expect(await errorCode(commitService().commit(command()))).toBe('PREVIEW_EXPIRED');
    clock.current = new Date(db.preview!.expires_at.getTime() - 1);
    expect(await errorCode(commitService().commit(command()))).toBe('NONE');
  });

  it.each([
    ['fingerprint berbeda', () => { db.preview = ujiPreview({ fingerprint: 'UJI-fingerprint-lain' }); }, 'PREVIEW_CHANGED'],
    ['reference revision berubah', () => { db.referenceRevision = 'REF-UJI-2'; }, 'PREVIEW_CHANGED'],
    ['preview tidak tersedia', () => { db.preview = null; }, 'PREVIEW_CHANGED'],
    ['preview milik batch lain', () => { db.preview = ujiPreview({ batch_id: UJI_BATCH_ID_2 }); }, 'PREVIEW_CHANGED'],
    ['preview memiliki error', () => { db.preview = ujiPreview({ error_count: 1 }); }, 'STATE_CONFLICT'],
    ['preview memiliki warning (C58-04 OPEN)', () => { db.preview = ujiPreview({ warning_issue_ids: ['w-1'] }); }, 'WARNING_ACKNOWLEDGEMENT_OPEN'],
  ])('%s → %s tanpa commit parsial', async (_label, arrange, expected) => {
    arrange();
    expect(await errorCode(commitService().commit(command()))).toBe(expected);
    expectNoPartialCommit();
  });

  it('acknowledged_warnings tidak kosong ditolak selama C58-04 OPEN', async () => {
    const code = await errorCode(commitService().commit(command({ body: { preview_fingerprint: 'UJI-fingerprint-1', acknowledged_warnings: ['w-1'] } })));
    expect(code).toBe('WARNING_ACKNOWLEDGEMENT_OPEN');
    expectNoPartialCommit();
  });

  it('cutoff tidak terverifikasi → CUTOFF_UNVERIFIED 422; audit FAILURE tanpa reason_code (bukan CUTOFF_UNVERIFIED, bukan TRANSACTION_FAILED)', async () => {
    const cutoff = '60000000-0000-4000-8000-000000000001';
    db.addBatch(ujiBatch({ cutoff_id: cutoff }));
    db.cutoffVerified = false;
    await expect(commitService().commit(command())).rejects.toMatchObject({ code: 'CUTOFF_UNVERIFIED', httpStatus: 422 });
    expect(db.cutoffChecked).toEqual([cutoff]);
    expect(db.writerCalls).toBe(0);
    expectNoPartialCommit();
    expect(db.auditAfterRollback.map((event) => [event.outcome, event.context_safe, event.batch_id]))
      .toEqual([['FAILURE', {}, UJI_BATCH_ID]]);
    expect(logger.entries).toHaveLength(0);
  });

  it('batch tanpa cutoff_id tetap boleh commit (keputusan PM 11 Des)', async () => {
    db.cutoffVerified = false;
    expect(await errorCode(commitService().commit(command()))).toBe('NONE');
    expect(db.cutoffChecked).toEqual([null]);
  });

  it('replay tidak terhalang perubahan cutoff setelah commit sukses', async () => {
    db.addBatch(ujiBatch({ cutoff_id: '60000000-0000-4000-8000-000000000001' }));
    const service = commitService();
    const first = await service.commit(command());
    db.cutoffVerified = false;
    expect(await service.commit(command())).toEqual(first);
  });

  it('kind tanpa DomainCommitWriter → SOURCE_REQUIRED', async () => {
    db.addBatch(ujiBatch({ kind: 'STOCK' }));
    expect(await errorCode(commitService().commit(command()))).toBe('SOURCE_REQUIRED');
    expectNoPartialCommit();
  });

  it('role/gudang tidak cocok → FORBIDDEN dengan audit DENIED; batch tidak ada → NOT_FOUND tanpa merujuk batch', async () => {
    db.authorizeDecision = 'SCOPE_DENIED';
    expect(await errorCode(commitService().commit(command()))).toBe('FORBIDDEN');
    expect(await errorCode(commitService().commit(command({ batch_id: UJI_BATCH_ID_2 })))).toBe('NOT_FOUND');
    expect(db.auditAfterRollback.map((event) => [event.outcome, event.context_safe.reason_code, event.batch_id])).toEqual([
      ['DENIED', 'ACCESS_DENIED', UJI_BATCH_ID],
      ['DENIED', 'ACCESS_DENIED', null],
    ]);
  });

  it('bukan pemilik → NOT_FOUND 404, audit DENIED tanpa batch/warehouse/mode, tanpa preview dibaca', async () => {
    db.addBatch(ujiBatch({ created_by: '10000000-0000-4000-8000-0000000000ff' }));
    await expect(commitService().commit(command())).rejects.toMatchObject({ code: 'NOT_FOUND', httpStatus: 404 });
    expect(db.calls).not.toContain('preview.read');
    expectNoPartialCommit();
    expect(db.auditAfterRollback.map((event) => [event.outcome, event.context_safe, event.batch_id, event.warehouse_id, event.mode]))
      .toEqual([['DENIED', { reason_code: 'ACCESS_DENIED' }, null, null, null]]);
  });
});

describe('SRS-52 commit: penolakan ACTUAL eksplisit (MODE_NOT_ENABLED 422)', () => {
  beforeEach(() => {
    db = new FakeImportDatabase();
    db.addBatch(ujiBatch({ mode: 'ACTUAL' }));
    db.preview = ujiPreview();
  });

  it('batch ACTUAL ditolak MODE_NOT_ENABLED 422 sebelum preview dibaca, walaupun authorizer mengizinkan', async () => {
    const promise = commitService().commit(command());
    await expect(promise).rejects.toMatchObject({ code: 'MODE_NOT_ENABLED', httpStatus: 422 });
    expect(db.calls).toContain('authorize');
    expect(db.calls).not.toContain('preview.read');
    expect(db.calls).not.toContain('reference.current');
    expect(db.writerCalls).toBe(0);
    expect(db.committed.domainRows).toHaveLength(0);
    expect(db.committed.idempotency.size).toBe(0);
    expect(db.committed.batches.get(UJI_BATCH_ID)?.state).toBe('VALIDATED');
    expect(db.auditAfterRollback.map((event) => [event.outcome, event.context_safe, event.mode])).toEqual([
      ['FAILURE', { reason_code: 'MODE_NOT_ENABLED' }, 'ACTUAL'],
    ]);
    expectSafeLogs();
  });

  it('authorizer yang menolak batch ACTUAL tetap menghasilkan FORBIDDEN lebih dulu', async () => {
    db.authorizeDecision = 'SCOPE_DENIED';
    expect(await errorCode(commitService().commit(command()))).toBe('FORBIDDEN');
    expect(db.calls).not.toContain('preview.read');
  });

  it('mode yang tidak dikenal juga ditolak MODE_NOT_ENABLED (fail-closed)', async () => {
    db = new FakeImportDatabase();
    db.addBatch(ujiBatch({ mode: 'SIMULATED' as never }));
    db.preview = ujiPreview();
    expect(await errorCode(commitService().commit(command()))).toBe('MODE_NOT_ENABLED');
    expect(db.calls).not.toContain('preview.read');
  });
});

describe('SRS-52 audit mapping: reason_code hanya dari allowlist #22 dan tepat secara semantik', () => {
  const EXPECTED: Record<ImportCommitErrorCode, string | undefined> = {
    BAD_REQUEST: undefined,
    NOT_FOUND: 'ACCESS_DENIED',
    FORBIDDEN: 'ACCESS_DENIED',
    IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
    PREVIEW_CHANGED: 'PREVIEW_CHANGED',
    PREVIEW_EXPIRED: 'PREVIEW_EXPIRED',
    STATE_CONFLICT: 'STATE_CONFLICT',
    WARNING_ACKNOWLEDGEMENT_OPEN: 'WARNING_ACKNOWLEDGEMENT_OPEN',
    SOURCE_REQUIRED: 'SOURCE_REQUIRED',
    MODE_NOT_ENABLED: 'MODE_NOT_ENABLED',
    // Error API 422, bukan reason_code audit jalur #71 (keputusan Adam 11 Des 22:48).
    CUTOFF_UNVERIFIED: undefined,
    TRANSACTION_FAILED: 'TRANSACTION_FAILED',
    TRANSACTION_OUTCOME_UNKNOWN: undefined,
  };

  it.each(Object.entries(EXPECTED))('%s → %s', (code, reason) => {
    expect(auditReasonFor(new ImportCommitError(code as ImportCommitErrorCode), code as ImportCommitErrorCode)).toBe(reason);
  });

  it('enam kode bisnis SRS-52 dipetakan ke string persis dan lolos allowlist audit', () => {
    const businessRejections: ImportCommitErrorCode[] = ['IDEMPOTENCY_CONFLICT', 'PREVIEW_CHANGED', 'PREVIEW_EXPIRED',
      'STATE_CONFLICT', 'WARNING_ACKNOWLEDGEMENT_OPEN', 'MODE_NOT_ENABLED'];
    for (const code of businessRejections) {
      const reason = auditReasonFor(new ImportCommitError(code), code);
      expect(reason).toBe(code);
      expect(() => createAuditRecord({ action: 'import.commit', outcome: 'FAILURE', correlation_id: UJI_CORRELATION,
        context_safe: reasonContext(reason) })).not.toThrow();
    }
  });

  it('TRANSACTION_OUTCOME_UNKNOWN tidak ada di allowlist audit (dicatat, tidak diubah)', () => {
    expect(() => createAuditRecord({ action: 'import.commit', outcome: 'FAILURE', correlation_id: UJI_CORRELATION,
      context_safe: { reason_code: 'TRANSACTION_OUTCOME_UNKNOWN' as never } })).toThrow();
  });

  it.each([
    ['STATE_CONFLICT', () => { db.addBatch(ujiBatch({ state: 'STAGED' })); }],
    ['PREVIEW_EXPIRED', () => { clock.current = new Date(db.preview!.expires_at.getTime()); }],
    ['PREVIEW_CHANGED', () => { db.preview = ujiPreview({ fingerprint: 'UJI-fingerprint-lain' }); }],
    ['WARNING_ACKNOWLEDGEMENT_OPEN', () => { db.preview = ujiPreview({ warning_issue_ids: ['w-1'] }); }],
  ])('%s end-to-end: audit FAILURE dengan reason_code yang sama', async (expected, arrange) => {
    arrange();
    expect(await errorCode(commitService().commit(command()))).toBe(expected);
    expect(db.auditAfterRollback.map((event) => [event.outcome, event.context_safe])).toEqual([['FAILURE', { reason_code: expected }]]);
  });

  it('SOURCE_REQUIRED end-to-end: audit FAILURE dengan reason_code SOURCE_REQUIRED', async () => {
    db.addBatch(ujiBatch({ kind: 'STOCK' }));
    expect(await errorCode(commitService().commit(command()))).toBe('SOURCE_REQUIRED');
    expect(db.auditAfterRollback.map((event) => [event.outcome, event.context_safe])).toEqual([['FAILURE', { reason_code: 'SOURCE_REQUIRED' }]]);
  });

  it('koneksi tidak dapat dibuka → respons TRANSACTION_FAILED, audit DATABASE_UNAVAILABLE, log aman', async () => {
    const service = new CommitService<FakeTx>({
      unitOfWork: { transaction: async () => { throw new UnitOfWorkUnavailableError(); } },
      batches: db.batches, authorizer: db.authorizer, previews: db.previews, references: db.references, cutoffs: db.cutoffs,
      writers: [db.writer('COUNT')], idempotency: db.idempotency, audit: db.audit, clock, logger,
    }, { idempotencyRetentionMs: RETENTION_MS });
    expect(await errorCode(service.commit(command()))).toBe('TRANSACTION_FAILED');
    expect(db.auditAfterRollback.map((event) => [event.outcome, event.context_safe, event.batch_id]))
      .toEqual([['FAILURE', { reason_code: 'DATABASE_UNAVAILABLE' }, null]]);
    expectSafeLogs();
  });

  it('cancel STATE_CONFLICT: audit FAILURE dengan reason_code STATE_CONFLICT', async () => {
    db.addBatch(ujiBatch({ state: 'COMMITTED' }));
    expect(await errorCode(cancelService().cancel({ actor: UJI_ACTOR, batch_id: UJI_BATCH_ID, correlation_id: UJI_CORRELATION, body: { reason: 'UJI' } })))
      .toBe('STATE_CONFLICT');
    expect(db.auditAfterRollback.map((event) => [event.action, event.outcome, event.context_safe]))
      .toEqual([['import.cancel', 'FAILURE', { reason_code: 'STATE_CONFLICT' }]]);
  });
});

describe('SRS-52 commit: validasi request sebelum transaksi', () => {
  it.each([
    ['key kosong', { idempotency_key: '' }],
    ['batch bukan UUID', { batch_id: 'WH-01' }],
    ['correlation bukan UUID', { correlation_id: 'uji-client' }],
    ['body tanpa acknowledged_warnings', { body: { preview_fingerprint: 'x' } }],
    ['body dengan field tambahan', { body: { preview_fingerprint: 'x', acknowledged_warnings: [], extra: 1 } }],
    ['fingerprint kosong', { body: { preview_fingerprint: '', acknowledged_warnings: [] } }],
    ['warning bukan string', { body: { preview_fingerprint: 'x', acknowledged_warnings: [1] } }],
  ])('%s → BAD_REQUEST tanpa membuka transaksi', async (_label, overrides) => {
    expect(await errorCode(commitService().commit(command(overrides as Partial<CommitCommand>)))).toBe('BAD_REQUEST');
    expect(db.calls).toHaveLength(0);
  });
});

describe('SRS-52 commit: fault injection setiap langkah', () => {
  it.each(FAULT_STEPS)('kegagalan pada %s → rollback penuh, TRANSACTION_FAILED, audit FAILURE terpisah, log aman', async (step) => {
    db.faultAt = step;
    let caught: unknown;
    try { await commitService().commit(command()); } catch (error) { caught = error; }
    expect(isImportCommitError(caught) && caught.code).toBe('TRANSACTION_FAILED');
    expectNoPartialCommit();
    expect(db.auditAfterRollback.map((event) => [event.outcome, event.context_safe.reason_code])).toEqual([['FAILURE', 'TRANSACTION_FAILED']]);
    expect(logger.entries).toEqual([{ code: 'IMPORT_MUTATION_FAILED', correlation_id: UJI_CORRELATION }]);
    expect(inspect(caught)).not.toContain('PRIVATE');
    expect(JSON.stringify(db.auditAfterRollback)).not.toContain('PRIVATE');
    expectSafeLogs();
  });

  it('audit FAILURE yang gagal ditulis tidak menutupi error asli dan hanya mencatat kode konstan', async () => {
    db.faultAt = 'domain.write';
    db.auditAfterRollbackFails = true;
    expect(await errorCode(commitService().commit(command()))).toBe('TRANSACTION_FAILED');
    expect(logger.entries).toEqual([
      { code: 'IMPORT_MUTATION_FAILED', correlation_id: UJI_CORRELATION },
      { code: 'AUDIT_UNAVAILABLE', correlation_id: UJI_CORRELATION },
    ]);
    expectSafeLogs();
  });

  it('committed_count dari writer yang tidak valid diperlakukan sebagai kegagalan transaksi', async () => {
    const service = new CommitService<FakeTx>({
      unitOfWork: db.unitOfWork, batches: db.batches, authorizer: db.authorizer, previews: db.previews,
      references: db.references, cutoffs: db.cutoffs, idempotency: db.idempotency, audit: db.audit, clock, logger,
      writers: [{ kind: 'COUNT', write: async () => ({ committed_count: -1 }) }],
    }, { idempotencyRetentionMs: RETENTION_MS });
    expect(await errorCode(service.commit(command()))).toBe('TRANSACTION_FAILED');
    expectNoPartialCommit();
  });
});

describe('SRS-52 commit: COMMIT dengan hasil tidak diketahui', () => {
  it('COMMIT tersimpan tetapi respons hilang → OUTCOME_UNKNOWN tanpa FAILURE palsu; retry key sama → replay', async () => {
    db.commitFault = 'lost-after-apply';
    const service = commitService();
    expect(await errorCode(service.commit(command()))).toBe('TRANSACTION_OUTCOME_UNKNOWN');
    expect(db.auditAfterRollback).toHaveLength(0);
    expect(logger.entries).toEqual([{ code: 'IMPORT_MUTATION_OUTCOME_UNKNOWN', correlation_id: UJI_CORRELATION }]);
    const retry = await service.commit(command());
    expect(retry).toEqual({ batch_id: UJI_BATCH_ID, state: 'COMMITTED', committed_count: 3 });
    expect(db.writerCalls).toBe(1);
  });

  it('COMMIT tidak tersimpan dan respons hilang → retry key sama menjalankan commit sekali', async () => {
    db.commitFault = 'lost-before-apply';
    const service = commitService();
    expect(await errorCode(service.commit(command()))).toBe('TRANSACTION_OUTCOME_UNKNOWN');
    expectNoPartialCommit();
    await service.commit(command());
    expect(db.committed.domainRows).toHaveLength(1);
    expect(committedBatchState()).toBe('COMMITTED');
  });
});

describe('SRS-52 konkurensi (fake kunci batch, bukan bukti PostgreSQL)', () => {
  it('dua commit paralel key sama + body sama → satu penulisan, dua respons identik', async () => {
    const service = commitService();
    const [a, b] = await Promise.all([service.commit(command()), service.commit(command())]);
    expect(a).toEqual(b);
    expect(db.writerCalls).toBe(1);
  });

  it('dua commit paralel key sama + body beda → satu sukses, satu IDEMPOTENCY_CONFLICT', async () => {
    const service = commitService();
    const codes = await Promise.all([
      errorCode(service.commit(command())),
      errorCode(service.commit(command({ body: { preview_fingerprint: 'UJI-fingerprint-2', acknowledged_warnings: [] } }))),
    ]);
    expect(codes.sort()).toEqual(['IDEMPOTENCY_CONFLICT', 'NONE']);
    expect(db.writerCalls).toBe(1);
  });

  it('dua key berbeda pada batch sama → satu sukses, satu STATE_CONFLICT', async () => {
    const service = commitService();
    const codes = await Promise.all([
      errorCode(service.commit(command())),
      errorCode(service.commit(command({ idempotency_key: 'uji-key-2' }))),
    ]);
    expect(codes.sort()).toEqual(['NONE', 'STATE_CONFLICT']);
    expect(db.writerCalls).toBe(1);
  });

  it.each(['commit-dulu', 'cancel-dulu'])('commit vs cancel paralel (%s) → tepat satu state terminal', async (order) => {
    const commit = () => errorCode(commitService().commit(command()));
    const cancel = () => errorCode(cancelService().cancel({ actor: UJI_ACTOR, batch_id: UJI_BATCH_ID, correlation_id: UJI_CORRELATION, body: { reason: 'UJI' } }));
    const [first, second] = order === 'commit-dulu' ? await Promise.all([commit(), cancel()]) : await Promise.all([cancel(), commit()]);
    expect([first, second].sort()).toEqual(['NONE', 'STATE_CONFLICT']);
    const state = committedBatchState();
    expect(state === 'COMMITTED' || state === 'CANCELLED').toBe(true);
    expect(db.committed.domainRows).toHaveLength(state === 'COMMITTED' ? 1 : 0);
  });
});

describe('SRS-52 cancel', () => {
  const cancelCommand = (body: unknown = { reason: `alasan bebas ${PRIVATE_SENTINEL}` }) => ({
    actor: UJI_ACTOR, batch_id: UJI_BATCH_ID, correlation_id: UJI_CORRELATION, body,
  });

  it('membatalkan batch VALIDATED, audit CANCELLED tanpa menyalin alasan', async () => {
    expect(await cancelService().cancel(cancelCommand())).toEqual({ batch_id: UJI_BATCH_ID, state: 'CANCELLED' });
    expect(committedBatchState()).toBe('CANCELLED');
    expect(db.committed.auditInTx.map((event) => [event.action, event.outcome, event.context_safe.reason_code]))
      .toEqual([['import.cancel', 'CANCELLED', 'USER_CANCELLED']]);
    expect(JSON.stringify(db.committed.auditInTx)).not.toContain('PRIVATE');
  });

  it('batch CANCELLED tidak dapat di-commit, batch COMMITTED tidak dapat dibatalkan', async () => {
    await cancelService().cancel(cancelCommand());
    expect(await errorCode(commitService().commit(command()))).toBe('STATE_CONFLICT');
    db.addBatch(ujiBatch({ id: UJI_BATCH_ID_2, state: 'COMMITTED' }));
    expect(await errorCode(cancelService().cancel({ ...cancelCommand(), batch_id: UJI_BATCH_ID_2 }))).toBe('STATE_CONFLICT');
  });

  it('pembatalan ulang oleh pemilik pada batch CANCELLED → 200 tanpa audit CANCELLED kedua (keputusan PM 11 Des)', async () => {
    await cancelService().cancel(cancelCommand());
    db.calls = [];
    expect(await cancelService().cancel(cancelCommand())).toEqual({ batch_id: UJI_BATCH_ID, state: 'CANCELLED' });
    expect(db.calls).not.toContain('batch.mark');
    expect(db.committed.auditInTx.filter((event) => event.outcome === 'CANCELLED')).toHaveLength(1);
    expect(db.auditAfterRollback).toHaveLength(0);
    expect(committedBatchState()).toBe('CANCELLED');
  });

  it('replay pembatalan tetap mewajibkan reason', async () => {
    await cancelService().cancel(cancelCommand());
    expect(await errorCode(cancelService().cancel(cancelCommand({ reason: ' ' })))).toBe('BAD_REQUEST');
  });

  it('bukan pemilik → NOT_FOUND 404 dengan audit DENIED tanpa batch/warehouse/mode, juga pada batch CANCELLED', async () => {
    const other = { ...UJI_ACTOR, actor_id: '10000000-0000-4000-8000-0000000000ff' };
    await expect(cancelService().cancel({ ...cancelCommand(), actor: other })).rejects.toMatchObject({ code: 'NOT_FOUND', httpStatus: 404 });
    expect(committedBatchState()).toBe('VALIDATED');
    await cancelService().cancel(cancelCommand());
    expect(await errorCode(cancelService().cancel({ ...cancelCommand(), actor: other }))).toBe('NOT_FOUND');
    expect(db.auditAfterRollback.map((event) => [event.action, event.outcome, event.context_safe, event.batch_id, event.warehouse_id, event.mode]))
      .toEqual([
        ['import.cancel', 'DENIED', { reason_code: 'ACCESS_DENIED' }, null, null, null],
        ['import.cancel', 'DENIED', { reason_code: 'ACCESS_DENIED' }, null, null, null],
      ]);
  });

  it('batch tidak ada → NOT_FOUND dengan audit DENIED batch_id null', async () => {
    expect(await errorCode(cancelService().cancel({ ...cancelCommand(), batch_id: UJI_BATCH_ID_2 }))).toBe('NOT_FOUND');
    expect(db.auditAfterRollback.map((event) => [event.outcome, event.batch_id])).toEqual([['DENIED', null]]);
  });

  it.each(['VALIDATED', 'CANCELLED'])('batch ACTUAL (%s) → MODE_NOT_ENABLED 422 tanpa mengubah state', async (state) => {
    db.addBatch(ujiBatch({ mode: 'ACTUAL', state }));
    await expect(cancelService().cancel(cancelCommand())).rejects.toMatchObject({ code: 'MODE_NOT_ENABLED', httpStatus: 422 });
    expect(db.calls).not.toContain('batch.mark');
    expect(committedBatchState()).toBe(state);
    expect(db.committed.auditInTx).toHaveLength(0);
    expect(db.auditAfterRollback.map((event) => [event.action, event.outcome, event.mode, event.context_safe]))
      .toEqual([['import.cancel', 'FAILURE', 'ACTUAL', { reason_code: 'MODE_NOT_ENABLED' }]]);
  });

  it('urutan cancel: otorisasi ditolak mendahului penolakan ACTUAL', async () => {
    db.addBatch(ujiBatch({ mode: 'ACTUAL' }));
    db.authorizeDecision = 'SCOPE_DENIED';
    expect(await errorCode(cancelService().cancel(cancelCommand()))).toBe('FORBIDDEN');
  });

  it.each([[{}], [{ reason: '  ' }], [{ reason: 1 }], [{ reason: 'x', extra: 1 }], [null]])('body %j → BAD_REQUEST', async (body) => {
    expect(await errorCode(cancelService().cancel(cancelCommand(body)))).toBe('BAD_REQUEST');
    expect(db.calls).toHaveLength(0);
  });

  it('role/gudang tidak cocok → FORBIDDEN; kegagalan mark → rollback dan TRANSACTION_FAILED', async () => {
    db.authorizeDecision = 'SCOPE_DENIED';
    expect(await errorCode(cancelService().cancel(cancelCommand()))).toBe('FORBIDDEN');
    db.authorizeDecision = 'ALLOWED';
    db.faultAt = 'batch.mark';
    expect(await errorCode(cancelService().cancel(cancelCommand()))).toBe('TRANSACTION_FAILED');
    expect(committedBatchState()).toBe('VALIDATED');
    expectSafeLogs();
  });
});

describe('SRS-52 otorisasi: batch tidak ada dan batch pengguna lain tidak dapat dibedakan', () => {
  const OTHER_OWNER = '10000000-0000-4000-8000-0000000000ff';
  const OTHER_WAREHOUSE = '20000000-0000-4000-8000-0000000000ff';
  const OTHER_CUTOFF = '60000000-0000-4000-8000-0000000000ff';
  const cancelOf = (batchId: string) => ({ actor: UJI_ACTOR, batch_id: batchId, correlation_id: UJI_CORRELATION, body: { reason: 'alasan' } });

  /** Semua yang dapat dilihat layer HTTP dari error: kode, status, pesan, dan properti milik error. */
  async function responseOf(promise: Promise<unknown>) {
    try {
      await promise;
    } catch (error) {
      expect(isImportCommitError(error)).toBe(true);
      const domainError = error as ImportCommitError;
      return {
        name: domainError.name,
        code: domainError.code,
        status: domainError.httpStatus,
        message: domainError.message,
        body: JSON.parse(JSON.stringify(domainError)) as unknown,
        own_keys: Object.getOwnPropertyNames(domainError).filter((key) => key !== 'stack').sort(),
        has_cause: 'cause' in domainError,
      };
    }
    throw new Error('promise seharusnya ditolak');
  }

  /** Batch milik pengguna lain dengan nilai yang mudah dikenali bila bocor ke respons. */
  function addOtherUsersBatch() {
    db.addBatch(ujiBatch({ id: UJI_BATCH_ID_2, created_by: OTHER_OWNER, warehouse_id: OTHER_WAREHOUSE, cutoff_id: OTHER_CUTOFF, kind: 'STOCK' }));
  }

  function deniedAudit() {
    return db.auditAfterRollback.map((event) => [event.action, event.outcome, event.context_safe, event.batch_id, event.warehouse_id, event.mode]);
  }

  function expectNoBatchData(response: Awaited<ReturnType<typeof responseOf>>) {
    const serialized = JSON.stringify(response);
    for (const leaked of [UJI_BATCH_ID, UJI_BATCH_ID_2, OTHER_OWNER, OTHER_WAREHOUSE, OTHER_CUTOFF, UJI_ACTOR.warehouse_ids[0], 'STOCK', 'COUNT', 'VALIDATED', 'UJI']) {
      expect(serialized).not.toContain(leaked);
    }
  }

  it('commit: respons batch tidak ada dan batch pengguna lain identik (kode, status, body)', async () => {
    const missing = await responseOf(commitService().commit(command({ batch_id: UJI_BATCH_ID_2 })));
    const missingAudit = deniedAudit();
    db = new FakeImportDatabase();
    db.addBatch(ujiBatch());
    db.preview = ujiPreview();
    addOtherUsersBatch();
    const otherUsers = await responseOf(commitService().commit(command({ batch_id: UJI_BATCH_ID_2 })));

    expect(otherUsers).toEqual(missing);
    expect(missing).toMatchObject({ code: 'NOT_FOUND', status: 404 });
    expectNoBatchData(missing);
    expect(deniedAudit()).toEqual(missingAudit);
    expect(missingAudit).toEqual([['import.commit', 'DENIED', { reason_code: 'ACCESS_DENIED' }, null, null, null]]);
    expect(db.calls).not.toContain('preview.read');
    expect(db.committed.batches.get(UJI_BATCH_ID_2)?.state).toBe('VALIDATED');
  });

  it('cancel: respons batch tidak ada dan batch pengguna lain identik (kode, status, body)', async () => {
    const missing = await responseOf(cancelService().cancel(cancelOf(UJI_BATCH_ID_2)));
    const missingAudit = deniedAudit();
    db = new FakeImportDatabase();
    db.addBatch(ujiBatch());
    addOtherUsersBatch();
    const otherUsers = await responseOf(cancelService().cancel(cancelOf(UJI_BATCH_ID_2)));

    expect(otherUsers).toEqual(missing);
    expect(missing).toMatchObject({ code: 'NOT_FOUND', status: 404 });
    expectNoBatchData(missing);
    expect(deniedAudit()).toEqual(missingAudit);
    expect(missingAudit).toEqual([['import.cancel', 'DENIED', { reason_code: 'ACCESS_DENIED' }, null, null, null]]);
    expect(db.calls).not.toContain('batch.mark');
    expect(db.committed.batches.get(UJI_BATCH_ID_2)?.state).toBe('VALIDATED');
  });

  it.each(['commit', 'cancel'] as const)('%s: FORBIDDEN 403 karena role/gudang tidak memuat data batch di respons', async (operation) => {
    db.addBatch(ujiBatch({ id: UJI_BATCH_ID_2, warehouse_id: OTHER_WAREHOUSE, cutoff_id: OTHER_CUTOFF, kind: 'STOCK' }));
    db.authorizeDecision = 'SCOPE_DENIED';
    const response = await responseOf(operation === 'commit'
      ? commitService().commit(command({ batch_id: UJI_BATCH_ID_2 }))
      : cancelService().cancel(cancelOf(UJI_BATCH_ID_2)));

    expect(response).toEqual({
      name: 'ImportCommitError', code: 'FORBIDDEN', status: 403, message: 'FORBIDDEN',
      body: { name: 'ImportCommitError', code: 'FORBIDDEN', httpStatus: 403 }, own_keys: ['code', 'httpStatus', 'message', 'name'], has_cause: false,
    });
    expectNoBatchData(response);
  });
});
