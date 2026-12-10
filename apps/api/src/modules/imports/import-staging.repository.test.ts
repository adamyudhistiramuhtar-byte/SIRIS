import { describe, expect, it } from 'vitest';
import { computeImportStageFingerprint, PostgresImportStagingRepository, sourceHash } from './import-staging.repository.js';
import { StageError } from './staging-contract.js';

function createFakeClient() {
  const queries: string[] = [];
  const client = {
    query: async (sql: string, _params?: unknown[]) => {
      queries.push(sql);
      if (sql.includes('FOR SHARE OF u, uw, w')) return { rowCount: 1, rows: [{}] };
      if (sql.includes('ON CONFLICT (actor_id, action_type, idempotency_key)')) return { rowCount: 1, rows: [] };
      if (sql.includes('FROM idempotency_records')) return { rowCount: 0, rows: [] };
      return { rowCount: 1, rows: [] };
    },
    release: () => undefined,
  };
  return { client, queries };
}

function createPool(client: unknown) {
  return { connect: async () => client } as never;
}

describe('Import staging idempotency (API-01)', () => {
  it('menghitung fingerprint deterministik dari payload staging', () => {
    const input = {
      kind: 'EXPECTED' as const,
      warehouseId: '10000000-0000-4000-8000-000000000001',
      mode: 'UJI' as const,
      contractVersion: 'proposed-0.1',
      sourceAdapterVersion: 'srs50-uji-fixture-0.1',
      sourceHash: sourceHash(Buffer.from('[]')),
      sourceReference: 'UJI-SRC-EXP-001',
      sourceTimezone: null,
      cutoffId: null,
      metadata: { kind: 'EXPECTED', warehouse_id: '10000000-0000-4000-8000-000000000001', mode: 'UJI', contract_version: 'proposed-0.1', source_name: 'UJI-expected.csv', source_reference: 'UJI-SRC-EXP-001' },
      rowCount: 0,
    };
    expect(computeImportStageFingerprint(input)).toBe(computeImportStageFingerprint(input));
    expect(computeImportStageFingerprint({ ...input, rowCount: 1 })).not.toBe(computeImportStageFingerprint(input));
  });

  it('menyimpan batch dan reservation idempotency pada transaksi yang sama', async () => {
    const { client, queries } = createFakeClient();
    const repository = new PostgresImportStagingRepository(createPool(client));
    const result = await repository.createBatch({
      actor: { actor_id: 'u-1', role: 'PURCHASING', warehouse_ids: ['w-1'] },
      metadata: {
        kind: 'EXPECTED', warehouse_id: '10000000-0000-4000-8000-000000000001', mode: 'UJI',
        contract_version: 'proposed-0.1', source_name: 'UJI-expected.csv', source_reference: 'UJI-SRC-EXP-001',
      },
      rows: [],
      fileName: 'expected.json',
      fileSize: 2,
      sourceAdapterVersion: 'srs50-uji-fixture-0.1',
      sourceMetadata: {},
      sourceHash: sourceHash(Buffer.from('[]')),
      correlationId: '00000000-0000-4000-8000-000000000001',
      idempotencyKey: '11111111-1111-4111-8111-111111111111',
      fingerprint: 'fingerprint-1',
    });

    expect(result.status).toBe('STAGED');
    expect(result.batch_id).toBeTruthy();
    expect(result.replayed).toBeUndefined();
    expect(queries.some((sql) => sql.includes('FROM idempotency_records'))).toBe(false);
    expect(client).toBeDefined();
  });

  it('menolak stage baru ketika reservation idempotency sudah berstatus non-COMPLETED', async () => {
    const queries: string[] = [];
    const client = {
      query: async (sql: string) => {
        queries.push(sql);
        if (sql.includes('FOR SHARE OF u, uw, w')) return { rowCount: 1, rows: [{}] };
        if (sql.includes('ON CONFLICT (actor_id, action_type, idempotency_key)')) return { rowCount: 0, rows: [] };
        if (sql.includes('FROM idempotency_records')) return { rowCount: 1, rows: [{ status: 'IN_PROGRESS', response_payload: null }] };
        return { rowCount: 1, rows: [] };
      },
      release: () => undefined,
    };
    const repository = new PostgresImportStagingRepository(createPool(client));
    await expect(
      repository.createBatch({
        actor: { actor_id: 'u-1', role: 'PURCHASING', warehouse_ids: ['w-1'] },
        metadata: {
          kind: 'EXPECTED', warehouse_id: '10000000-0000-4000-8000-000000000001', mode: 'UJI',
          contract_version: 'proposed-0.1', source_name: 'UJI-expected.csv', source_reference: 'UJI-SRC-EXP-001',
        },
        rows: [],
        fileName: 'expected.json',
        fileSize: 2,
        sourceAdapterVersion: 'srs50-uji-fixture-0.1',
        sourceMetadata: {},
        sourceHash: sourceHash(Buffer.from('[]')),
        correlationId: '00000000-0000-4000-8000-000000000001',
        idempotencyKey: '11111111-1111-4111-8111-111111111111',
        fingerprint: 'fingerprint-1',
      }),
    ).rejects.toBeInstanceOf(StageError);
  });

  it('mengembalikan replay dengan penanda replayed untuk key dan fingerprint yang sama', async () => {
    const client = {
      query: async (sql: string) => {
        if (sql.includes('FOR SHARE OF u, uw, w')) return { rowCount: 1, rows: [{}] };
        if (sql.includes('ON CONFLICT (actor_id, action_type, idempotency_key)')) return { rowCount: 0, rows: [] };
        if (sql.includes('FROM idempotency_records')) return {
          rowCount: 1,
          rows: [{ status: 'COMPLETED', response_payload: { batch_id: 'staged-uji-1', fingerprint: 'fingerprint-1' } }],
        };
        if (sql.includes('FROM import_batches')) return {
          rowCount: 1,
          rows: [{
            batch_id: 'staged-uji-1', kind: 'EXPECTED',
            warehouse_id: '10000000-0000-4000-8000-000000000001', mode: 'UJI', status: 'STAGED',
            contract_version: 'proposed-0.1', source_adapter_version: 'srs50-uji-fixture-0.1',
            source_hash: sourceHash(Buffer.from('[]')), row_count: 0,
          }],
        };
        return { rowCount: 0, rows: [] };
      },
      release: () => undefined,
    };
    const repository = new PostgresImportStagingRepository(createPool(client));
    const result = await repository.createBatch({
      actor: { actor_id: 'u-1', role: 'PURCHASING', warehouse_ids: ['w-1'] },
      metadata: {
        kind: 'EXPECTED', warehouse_id: '10000000-0000-4000-8000-000000000001', mode: 'UJI',
        contract_version: 'proposed-0.1', source_name: 'UJI-expected.csv', source_reference: 'UJI-SRC-EXP-001',
      },
      rows: [],
      fileName: 'expected.json',
      fileSize: 2,
      sourceAdapterVersion: 'srs50-uji-fixture-0.1',
      sourceMetadata: {},
      sourceHash: sourceHash(Buffer.from('[]')),
      correlationId: '00000000-0000-4000-8000-000000000001',
      idempotencyKey: '11111111-1111-4111-8111-111111111111',
      fingerprint: 'fingerprint-1',
    });
    expect(result.batch_id).toBe('staged-uji-1');
    expect(result.replayed).toBe(true);
  });

  it('menolak key yang sama dengan fingerprint berbeda', async () => {
    const client = {
      query: async (sql: string) => {
        if (sql.includes('FOR SHARE OF u, uw, w')) return { rowCount: 1, rows: [{}] };
        if (sql.includes('ON CONFLICT (actor_id, action_type, idempotency_key)')) return { rowCount: 0, rows: [] };
        if (sql.includes('FROM idempotency_records')) return {
          rowCount: 1,
          rows: [{ status: 'COMPLETED', response_payload: { batch_id: 'staged-uji-1', fingerprint: 'fingerprint-lain' } }],
        };
        return { rowCount: 1, rows: [] };
      },
      release: () => undefined,
    };
    const repository = new PostgresImportStagingRepository(createPool(client));
    await expect(
      repository.createBatch({
        actor: { actor_id: 'u-1', role: 'PURCHASING', warehouse_ids: ['w-1'] },
        metadata: {
          kind: 'EXPECTED', warehouse_id: '10000000-0000-4000-8000-000000000001', mode: 'UJI',
          contract_version: 'proposed-0.1', source_name: 'UJI-expected.csv', source_reference: 'UJI-SRC-EXP-001',
        },
        rows: [],
        fileName: 'expected.json',
        fileSize: 2,
        sourceAdapterVersion: 'srs50-uji-fixture-0.1',
        sourceMetadata: {},
        sourceHash: sourceHash(Buffer.from('[]')),
        correlationId: '00000000-0000-4000-8000-000000000001',
        idempotencyKey: '11111111-1111-4111-8111-111111111111',
        fingerprint: 'fingerprint-1',
      }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT', statusCode: 409 });
  });
});
