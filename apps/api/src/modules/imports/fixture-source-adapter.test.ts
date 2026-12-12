import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FixtureSourceAdapter } from './fixture-source-adapter.js';
import { StageError, importKinds, stageMetadata, type ImportKind } from './staging-contract.js';

const fixturePaths: Record<ImportKind, string> = {
  EXPECTED: '../../../../../database/fixtures/uji/expected.proposed-0.1.json',
  COMMITMENT: '../../../../../database/fixtures/uji/commitment.proposed-0.1.json',
  RECEIVING: '../../../../../database/fixtures/uji/receiving.proposed-0.1.json',
  STOCK: '../../../../../database/fixtures/uji/stock.proposed-0.1.json',
  COUNT: '../../../../../database/fixtures/uji/count.proposed-0.1.json',
};

async function readFixture(kind: ImportKind): Promise<Buffer> {
  return readFile(fileURLToPath(new URL(fixturePaths[kind], import.meta.url)));
}

describe('FixtureSourceAdapter', () => {
  it.each(importKinds)('normalizes the versioned synthetic %s fixture', async (kind) => {
    const adapter = new FixtureSourceAdapter(kind);
    const rows = adapter.parse(await readFixture(kind), kind === 'STOCK' ? 'balance' : 'file');

    expect(adapter.version).toBe('uji-fixture/proposed-0.1');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.map((row) => row.row_number)).toEqual(
      [...rows.map((row) => row.row_number)].sort((left, right) => left - right),
    );
    expect(rows.every((row) => Object.keys(row.normalized).length > 0)).toBe(true);
  });

  it('preserves decimal strings and distinguishes COUNT null from zero', async () => {
    const count = new FixtureSourceAdapter('COUNT');
    const rows = count.parse(await readFixture('COUNT'), 'file');

    expect(typeof rows[0]?.normalized.physical_quantity).toBe('string');
    expect(rows.some((row) => row.normalized.physical_quantity === null)).toBe(true);
    expect(rows.some((row) => row.normalized.physical_quantity === '0.000000')).toBe(true);
  });

  it('rejects unknown normalized fields without exposing raw source content', async () => {
    const fixture = JSON.parse((await readFixture('EXPECTED')).toString('utf8')) as {
      rows: Array<{ normalized: Record<string, unknown> }>;
    };
    fixture.rows[0]!.normalized.unapproved_source_alias = 'sensitive-value';
    const adapter = new FixtureSourceAdapter('EXPECTED');

    try {
      adapter.parse(Buffer.from(JSON.stringify(fixture)), 'file');
      throw new Error('Expected invalid fixture to fail closed.');
    } catch (error) {
      expect(error).toBeInstanceOf(StageError);
      expect(error).toMatchObject({ code: 'INVALID_FILE' });
      expect((error as Error).message).not.toContain('sensitive-value');
    }
  });

  it('rejects duplicate row numbers and rows assigned to another component', async () => {
    const fixture = JSON.parse((await readFixture('EXPECTED')).toString('utf8')) as {
      rows: Array<{ row_number: number; normalized: Record<string, unknown> }>;
    };
    fixture.rows[1]!.row_number = fixture.rows[0]!.row_number;
    const adapter = new FixtureSourceAdapter('EXPECTED');

    expect(() => adapter.parse(Buffer.from(JSON.stringify(fixture)), 'file')).toThrowError(
      expect.objectContaining({ code: 'INVALID_FILE' }),
    );

    const validFixture = JSON.parse((await readFixture('EXPECTED')).toString('utf8')) as {
      rows: Array<{ row_number: number; component?: string; normalized: Record<string, unknown> }>;
    };
    validFixture.rows[0]!.component = 'balance';
    expect(() => adapter.parse(Buffer.from(JSON.stringify(validFixture)), 'file')).toThrowError(
      expect.objectContaining({ code: 'INVALID_FILE' }),
    );
  });

  it('rejects a fixture for another kind or contract version', async () => {
    const fixture = JSON.parse((await readFixture('EXPECTED')).toString('utf8')) as Record<string, unknown>;
    const adapter = new FixtureSourceAdapter('EXPECTED');
    fixture.contract_version = 'unknown-version';

    expect(() => adapter.parse(Buffer.from(JSON.stringify(fixture)), 'file')).toThrowError(
      expect.objectContaining({ code: 'INVALID_FILE' }),
    );

    fixture.kind = 'COMMITMENT';
    fixture.contract_version = 'proposed-0.1';
    expect(() => adapter.parse(Buffer.from(JSON.stringify(fixture)), 'file')).toThrowError(
      expect.objectContaining({ code: 'INVALID_FILE' }),
    );
  });

  it('accepts only an explicit UJI staging scope', () => {
    const metadata = {
      kind: 'EXPECTED',
      warehouse_id: '00000000-0000-4000-8000-000000000001',
      mode: 'UJI',
      contract_version: 'proposed-0.1',
      source_name: 'UJI-expected.json',
      source_reference: 'UJI-SRC-EXP-001',
    };

    expect(stageMetadata.safeParse(metadata).success).toBe(true);
    expect(stageMetadata.safeParse({ ...metadata, mode: 'ACTUAL' }).success).toBe(false);
  });

  it('keeps adapter version separate from the normalized contract version and returns source metadata', async () => {
    const parsed = new FixtureSourceAdapter('EXPECTED').parsePackage(await readFixture('EXPECTED'), 'file');
    expect(parsed).toMatchObject({
      kind: 'EXPECTED',
      source_adapter_version: 'uji-fixture/proposed-0.1',
      contract_version: 'proposed-0.1',
      metadata: { mode: 'UJI', contract_version: 'proposed-0.1' },
    });
  });
});
