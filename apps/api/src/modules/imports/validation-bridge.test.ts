import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { FixtureSourceAdapter } from './fixture-source-adapter.js';
import { StageError, type StageMetadata, type StageResult } from './staging-contract.js';
import { createStagedValidationBridge, type InternalValidationInput } from './validation-bridge.js';

const metadata: StageMetadata = {
  kind: 'EXPECTED',
  warehouse_id: '00000000-0000-4000-8000-000000000001',
  mode: 'UJI',
  contract_version: 'proposed-0.1',
  source_name: 'UJI-expected.json',
  source_reference: 'UJI-SRC-EXP-001',
};

const source = {
  batch_id: '00000000-0000-4000-8000-000000000010',
  kind: 'EXPECTED',
  warehouse_id: metadata.warehouse_id,
  mode: 'UJI',
  status: 'STAGED',
  contract_version: metadata.contract_version,
  source_adapter_version: 'uji-fixture/proposed-0.1',
  source_hash: 'a'.repeat(64),
  row_count: 2,
  correlation_id: '00000000-0000-4000-8000-000000000011',
} satisfies StageResult;

async function parseExpectedFixture() {
  const url = new URL('../../../../../database/fixtures/uji/expected.proposed-0.1.json', import.meta.url);
  const bytes = await readFile(fileURLToPath(url));
  return new FixtureSourceAdapter('EXPECTED').parse(bytes, 'file').map((row) => ({ ...row, component: 'file' }));
}

function createResolver(version = 'proposed-0.1') {
  return { resolve: vi.fn(() => version) };
}

describe('staged validation bridge', () => {
  it('maps staged UJI rows through an explicit adapter-to-normalized contract mapping', async () => {
    const rows = await parseExpectedFixture();
    let received: InternalValidationInput | undefined;
    const bridge = createStagedValidationBridge({
      resolveContract: createResolver(),
      validate: vi.fn(async (input) => {
        received = input;
        return { status: 'VALID', errorCount: 0, warningCount: 0 };
      }),
    });

    const result = await bridge.validate({ batch: source, sourceAdapterVersion: source.source_adapter_version, metadata, rows, validationVersion: 'uji-validator-1' });

    expect(result).toMatchObject({
      batchId: source.batch_id,
      sourceAdapterVersion: 'uji-fixture/proposed-0.1',
      normalizedContractVersion: 'proposed-0.1',
      rowCount: 2,
      validation: { status: 'VALID', errorCount: 0, warningCount: 0 },
    });
    expect(received).toMatchObject({
      batchId: source.batch_id,
      kind: 'EXPECTED',
      warehouseId: metadata.warehouse_id,
      mode: 'UJI',
      contractVersion: 'proposed-0.1',
      sourceHash: source.source_hash,
      metadata: { ...metadata, contract_version: 'proposed-0.1' },
      validationVersion: 'uji-validator-1',
    });
    expect(received?.rows[0]).toEqual({
      rowNumber: 1,
      component: 'file',
      normalized: rows[0]?.normalized,
    });
  });

  it('fails closed when the source adapter has no explicit normalized contract mapping', async () => {
    const validate = vi.fn();
    const bridge = createStagedValidationBridge({
      resolveContract: { resolve: vi.fn(() => undefined) },
      validate,
    });

    await expect(bridge.validate({
      batch: source,
      sourceAdapterVersion: source.source_adapter_version,
      metadata,
      rows: await parseExpectedFixture(),
      validationVersion: 'uji-validator-1',
    })).rejects.toMatchObject({ code: 'SOURCE_REQUIRED' });
    expect(validate).not.toHaveBeenCalled();
  });

  it('rejects an ACTUAL or mismatched batch context before validation', async () => {
    const validate = vi.fn();
    const bridge = createStagedValidationBridge({ resolveContract: createResolver(), validate });

    await expect(bridge.validate({
      batch: { ...source, mode: 'ACTUAL' } as unknown as StageResult,
      sourceAdapterVersion: source.source_adapter_version,
      metadata,
      rows: await parseExpectedFixture(),
      validationVersion: 'uji-validator-1',
    })).rejects.toBeInstanceOf(StageError);
    await expect(bridge.validate({
      batch: { ...source, row_count: 1 },
      sourceAdapterVersion: source.source_adapter_version,
      metadata,
      rows: await parseExpectedFixture(),
      validationVersion: 'uji-validator-1',
    })).rejects.toMatchObject({ code: 'INVALID_METADATA' });
    expect(validate).not.toHaveBeenCalled();
  });

  it('propagates validator failure without manufacturing a success result', async () => {
    const failure = new Error('reference snapshot unavailable');
    const bridge = createStagedValidationBridge({
      resolveContract: createResolver(),
      validate: vi.fn(async () => { throw failure; }),
    });

    await expect(bridge.validate({
      batch: source,
      sourceAdapterVersion: source.source_adapter_version,
      metadata,
      rows: await parseExpectedFixture(),
      validationVersion: 'uji-validator-1',
    })).rejects.toBe(failure);
  });
});
