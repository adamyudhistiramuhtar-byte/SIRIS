import { describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { canonicalAuditAction, recordAuditEvent, type AuditEventInput } from '../audit/audit.repository.js';
import { PostgresImportStagingRepository } from '../modules/imports/import-staging.repository.js';
import { StageError } from '../modules/imports/staging-contract.js';
import type { StageActor, StageMetadata } from '../modules/imports/staging-contract.js';

interface RecordedQuery {
  text: string;
  values?: unknown[];
}

interface FakeClient {
  queries: RecordedQuery[];
  release: () => void;
  query: (text: string, values?: unknown[]) => Promise<unknown>;
}

function createFakeClient(queries: RecordedQuery[], failOn?: string): FakeClient {
  const client: FakeClient = {
    queries,
    release: () => undefined,
    query: async (text: string, values?: unknown[]) => {
      queries.push({ text, values });
      if (failOn && text.includes(failOn)) throw new Error('simulated staging failure');
      return { rows: [], rowCount: 1 };
    },
  };
  return client;
}

function createFakePool(clients: FakeClient[], factory?: (index: number) => FakeClient): Pool {
  const pool = {
    connect: async () => {
      const client = (factory ?? (() => createFakeClient([], undefined)))(clients.length);
      clients.push(client);
      return client;
    },
  };
  return pool as unknown as Pool;
}

describe('UC-15 audit repository: catat kegagalan operasi setelah rollback', () => {
  it('mencatat event import.stage dengan outcome FAILURE pada transaksi audit baru', async () => {
    const clients: FakeClient[] = [];
    const pool = createFakePool(clients);
    const event: AuditEventInput = {
      actorId: 'actor-1',
      warehouseId: 'warehouse-1',
      mode: 'UJI',
      batchId: 'batch-1',
      action: 'import.stage',
      outcome: 'FAILURE',
      correlationId: 'correlation-1',
      contextSafe: { kind: 'EXPECTED', failure_code: 'STAGING_FAILED' },
    };

    await recordAuditEvent(pool, event);

    expect(clients[0]!.queries.map((item) => item.text)).toEqual([
      'BEGIN',
      'INSERT INTO audit_events\n      (actor_id, warehouse_id, mode, batch_id, action, outcome, correlation_id, context_safe)\n     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)',
      'COMMIT',
    ]);
  });

  it('menyimpan staging batch yang gagal dan tetap melempar StageError', async () => {
    const clients: FakeClient[] = [];
    const pool = createFakePool(clients, (index) => createFakeClient([], index === 0 ? 'INSERT INTO staging_rows' : undefined));
    const metadata: StageMetadata = {
      kind: 'EXPECTED',
      warehouse_id: 'warehouse-1',
      mode: 'UJI',
      contract_version: 'proposed-0.1',
      source_name: 'UJI-expected.csv',
      source_reference: 'UJI-SRC-EXPECTED-001',
    };
    const actor: StageActor = { actor_id: 'actor-1', role: 'PURCHASING', warehouse_ids: ['warehouse-1'] };
    const repository = new PostgresImportStagingRepository(pool as never);

    let caught: unknown;
    try {
      await repository.createBatch({
        actor,
        metadata,
        rows: [{ row_number: 1, component: 'file', raw: {}, normalized: {} }],
        fileName: 'expected.proposed-0.1.json',
        fileSize: 10,
        sourceAdapterVersion: 'uji-fixture/proposed-0.1',
        sourceMetadata: {},
        sourceHash: 'a'.repeat(64),
        correlationId: 'correlation-2',
      });
    } catch (error) { caught = error; }

    expect(caught).toBeInstanceOf(StageError);
    expect((caught as StageError).code).toBe('STAGING_FAILED');
    expect(clients[1]!.queries.map((item) => item.text)).toEqual([
      'BEGIN',
      'INSERT INTO audit_events\n      (actor_id, warehouse_id, mode, batch_id, action, outcome, correlation_id, context_safe)\n     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)',
      'COMMIT',
    ]);
  });

  it('memetakan aksi legacy ke katalog kanonik import.* tanpa mengubah histori', () => {
    expect(canonicalAuditAction('IMPORT_STAGED')).toBe('import.stage');
    expect(canonicalAuditAction('IMPORT_VALIDATED')).toBe('import.validate');
    expect(canonicalAuditAction('IMPORT_COMMITTED')).toBe('import.commit');
    expect(canonicalAuditAction('IMPORT_CANCELLED')).toBe('import.cancel');
    expect(canonicalAuditAction('import.stage')).toBe('import.stage');
  });
});
