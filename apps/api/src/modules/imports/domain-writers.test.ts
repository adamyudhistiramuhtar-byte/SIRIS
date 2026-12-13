import { describe, expect, it } from 'vitest';
import type { PoolClient } from 'pg';
import { UJI_DOMAIN_COMMIT_WRITERS } from './domain-writers.js';
import type { DomainCommitContext } from './domain-commit.js';
import type { ImportKind } from './staging-contract.js';

const WAREHOUSE = '10000000-0000-4000-8000-000000000001';
const CUTOFF = '20000000-0000-4000-8000-000000000001';
const BATCH = '30000000-0000-4000-8000-000000000001';

interface QueryCall {
  sql: string;
  values: unknown[] | undefined;
}

function context(kind: ImportKind): DomainCommitContext {
  return {
    batch: {
      batch_id: BATCH,
      kind,
      warehouse_id: WAREHOUSE,
      cutoff_id: kind === 'STOCK' || kind === 'COUNT' ? CUTOFF : null,
    } as never,
    actor: { actor_id: 'u-1', role: 'WAREHOUSE', warehouse_ids: [WAREHOUSE] },
    correlationId: '00000000-0000-4000-8000-000000000001',
    idempotencyKey: '11111111-1111-4111-8111-111111111111',
  };
}

function fakeClient(
  respond: (call: QueryCall) => { rowCount?: number; rows?: unknown[] } | undefined,
): { client: PoolClient; calls: QueryCall[] } {
  const calls: QueryCall[] = [];
  const client = {
    query: async (sql: string, values?: unknown[]) => {
      const call = { sql, values };
      calls.push(call);
      return respond(call) ?? { rowCount: 1, rows: [] };
    },
  } as unknown as PoolClient;
  return { client, calls };
}

const rows = (items: unknown[]) => ({ rowCount: items.length, rows: items });

function is(sql: string, fragment: string): boolean {
  return sql.includes(fragment);
}

describe('Domain writers UJI', () => {
  it('EXPECTED memetakan material/supplier UJI dan menulis inbound_references', async () => {
    const { client, calls } = fakeClient(({ sql }) => {
      if (is(sql, 'FROM staging_rows')) {
        return rows([{
          id: 'sr-1',
          normalized: {
            source_ref: 'UJI-IN-1',
            material_code: 'UJI-MAT-01',
            supplier_code: 'UJI-SUP-01',
            uom: 'KG',
            requested_date: '2026-12-12',
            expected_quantity: '10.000000',
          },
        }]);
      }
      if (is(sql, 'FROM materials')) return rows([{ id: 'mat-1' }]);
      if (is(sql, 'FROM suppliers')) return rows([{ id: 'sup-1' }]);
      return undefined;
    });
    await UJI_DOMAIN_COMMIT_WRITERS.EXPECTED.write(client, context('EXPECTED'));
    const insert = calls.find((call) => is(call.sql, 'INSERT INTO inbound_references'));
    expect(insert?.values).toEqual([
      WAREHOUSE, 'UJI-IN-1', 'mat-1', 'sup-1', 'KG', '2026-12-12', '10.000000', 'sr-1',
    ]);
  });

  it('EXPECTED menolak kuantitas negatif dan referensi master yang tidak ada', async () => {
    const negative = fakeClient(({ sql }) => {
      if (is(sql, 'FROM staging_rows')) {
        return rows([{
          id: 'sr-1',
          normalized: {
            source_ref: 'UJI-IN-1', material_code: 'M', supplier_code: 'S',
            uom: 'KG', requested_date: '2026-12-12', expected_quantity: '-1',
          },
        }]);
      }
      return undefined;
    });
    await expect(UJI_DOMAIN_COMMIT_WRITERS.EXPECTED.write(negative.client, context('EXPECTED')))
      .rejects.toMatchObject({ code: 'STATE_CONFLICT' });

    const missing = fakeClient(({ sql }) => {
      if (is(sql, 'FROM staging_rows')) {
        return rows([{
          id: 'sr-1',
          normalized: {
            source_ref: 'UJI-IN-1', material_code: 'M', supplier_code: 'S',
            uom: 'KG', requested_date: '2026-12-12', expected_quantity: '1',
          },
        }]);
      }
      return undefined;
    });
    await expect(UJI_DOMAIN_COMMIT_WRITERS.EXPECTED.write(missing.client, context('EXPECTED')))
      .rejects.toMatchObject({ code: 'INVALID_METADATA' });
  });

  it('COMMITMENT menolak CHANGE tanpa INITIAL dan menerima INITIAL lalu CHANGE', async () => {
    const changeOnly = fakeClient(({ sql }) => {
      if (is(sql, 'FROM staging_rows')) {
        return rows([{
          id: 'sr-1',
          normalized: {
            inbound_source_ref: 'UJI-IN-1', event_ref: 'E1', event_type: 'CHANGE',
            promised_date: '2026-12-12', event_at: '2026-12-12T08:00:00Z',
          },
        }]);
      }
      if (is(sql, 'FROM inbound_references')) return rows([{ id: 'inb-1' }]);
      if (is(sql, "event_type = 'INITIAL'")) return { rowCount: 0, rows: [] };
      return undefined;
    });
    await expect(UJI_DOMAIN_COMMIT_WRITERS.COMMITMENT.write(changeOnly.client, context('COMMITMENT')))
      .rejects.toMatchObject({ code: 'STATE_CONFLICT' });

    const initialThenChange = fakeClient(({ sql }) => {
      if (is(sql, 'FROM staging_rows')) {
        return rows([
          {
            id: 'sr-1',
            normalized: {
              inbound_source_ref: 'UJI-IN-1', event_ref: 'E1', event_type: 'INITIAL',
              promised_date: '2026-12-12', event_at: '2026-12-12T08:00:00Z',
            },
          },
          {
            id: 'sr-2',
            normalized: {
              inbound_source_ref: 'UJI-IN-1', event_ref: 'E2', event_type: 'CHANGE',
              promised_date: '2026-12-13', event_at: '2026-12-13T08:00:00Z',
            },
          },
        ]);
      }
      if (is(sql, 'FROM inbound_references')) return rows([{ id: 'inb-1' }]);
      return undefined;
    });
    await UJI_DOMAIN_COMMIT_WRITERS.COMMITMENT.write(initialThenChange.client, context('COMMITMENT'));
    expect(initialThenChange.calls.filter((call) => is(call.sql, 'INSERT INTO commitment_events'))).toHaveLength(2);
  });

  it('RECEIVING menolak event setelah inbound ditutup (OD-06)', async () => {
    const { client } = fakeClient(({ sql }) => {
      if (is(sql, 'FROM staging_rows')) {
        return rows([{
          id: 'sr-1',
          normalized: {
            inbound_source_ref: 'UJI-IN-1', event_ref: 'R1', received_quantity: '1',
            uom: 'KG', received_at: '2026-12-12T08:00:00Z', is_closing: false, closing_reference: null,
          },
        }]);
      }
      if (is(sql, 'FROM inbound_references')) return rows([{ id: 'inb-1' }]);
      if (is(sql, 'FROM receiving_events')) return { rowCount: 1, rows: [{}] };
      return undefined;
    });
    await expect(UJI_DOMAIN_COMMIT_WRITERS.RECEIVING.write(client, context('RECEIVING')))
      .rejects.toMatchObject({ code: 'STATE_CONFLICT' });
  });

  it('STOCK menulis header snapshot dan lines dari QTY AKHIR', async () => {
    const { client, calls } = fakeClient(({ sql, values }) => {
      if (is(sql, 'FROM staging_rows')) {
        return rows([
          { id: 'sr-1', raw: { raw: { 'QTY AKHIR': '10', 'QTY TERSEDIA': '8' } }, normalized: { material_code: 'M1', uom: 'KG', system_quantity: '10.000000' } },
          { id: 'sr-2', raw: { raw: { 'QTY AKHIR': '2.5' } }, normalized: { material_code: 'M2', uom: 'KG', system_quantity: '2.500000' } },
        ]);
      }
      if (is(sql, 'INSERT INTO stock_snapshots')) return rows([{ id: 'snap-1' }]);
      if (is(sql, 'FROM materials')) return rows([{ id: `mat-${String(values?.[0])}` }]);
      return undefined;
    });
    await UJI_DOMAIN_COMMIT_WRITERS.STOCK.write(client, context('STOCK'));
    expect(calls.filter((call) => is(call.sql, 'INSERT INTO stock_lines'))).toHaveLength(2);
    const support = calls.filter((call) => is(call.sql, 'INSERT INTO stock_support_rows'));
    expect(support).toHaveLength(1);
    expect(support[0]?.values).toEqual(['snap-1', 'QTY TERSEDIA', JSON.stringify({ value: '8' }), 'sr-1']);
  });

  it('COUNT menulis sesi dan menolak duplikat material/UOM', async () => {
    const duplicate = fakeClient(({ sql }) => {
      if (is(sql, 'FROM staging_rows')) {
        return rows([
          { id: 'sr-1', normalized: { material_code: 'M1', uom: 'KG', is_counted: true, physical_quantity: '1' } },
          { id: 'sr-2', normalized: { material_code: 'M1', uom: 'KG', is_counted: true, physical_quantity: '2' } },
        ]);
      }
      if (is(sql, 'INSERT INTO count_sessions')) return rows([{ id: 'ses-1' }]);
      if (is(sql, 'FROM materials')) return rows([{ id: 'mat-1' }]);
      return undefined;
    });
    await expect(UJI_DOMAIN_COMMIT_WRITERS.COUNT.write(duplicate.client, context('COUNT')))
      .rejects.toMatchObject({ code: 'STATE_CONFLICT' });
  });
});

describe('SRS-59 nama komponen support STOCK', () => {
  function stockWithSupport(component: string) {
    return fakeClient(({ sql, values }) => {
      if (is(sql, 'FROM staging_rows')) {
        return rows([
          { id: 'sr-1', raw: { raw: { 'QTY AKHIR': '10', [component]: 'nilai' } }, normalized: { material_code: 'M1', uom: 'KG', system_quantity: '10.000000' } },
        ]);
      }
      if (is(sql, 'INSERT INTO stock_snapshots')) return rows([{ id: 'snap-1' }]);
      if (is(sql, 'FROM materials')) return rows([{ id: `mat-${String(values?.[0])}` }]);
      return undefined;
    });
  }

  it.each([
    ['kosong', ''],
    ['65 karakter', 'S'.repeat(65)],
  ])('nama komponen %s menggagalkan paket dengan INVALID_METADATA tanpa baris support', async (_label, component) => {
    const { client, calls } = stockWithSupport(component);

    await expect(UJI_DOMAIN_COMMIT_WRITERS.STOCK.write(client, context('STOCK')))
      .rejects.toMatchObject({ statusCode: 422, code: 'INVALID_METADATA' });
    expect(calls.filter((call) => is(call.sql, 'INSERT INTO stock_support_rows'))).toHaveLength(0);
  });

  it('nama komponen 64 karakter diterima dan disimpan apa adanya', async () => {
    const component = 'S'.repeat(64);
    const { client, calls } = stockWithSupport(component);

    await UJI_DOMAIN_COMMIT_WRITERS.STOCK.write(client, context('STOCK'));

    const support = calls.filter((call) => is(call.sql, 'INSERT INTO stock_support_rows'));
    expect(support).toHaveLength(1);
    expect(support[0]?.values).toEqual(['snap-1', component, JSON.stringify({ value: 'nilai' }), 'sr-1']);
  });
});
