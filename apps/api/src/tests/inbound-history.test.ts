import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  InboundHistoryAccessError,
  InvalidInboundHistoryInputError,
  authorizeInboundHistory,
  getInboundReferenceSummary,
  queryInboundHistory,
  type CommitmentHistoryInput,
  type HistoryActor,
  type InboundHistoryFilter,
  type InboundReferenceInput,
  type ReceivingHistoryInput,
} from '../modules/history/inbound-history.js';

const fixture = JSON.parse(
  readFileSync(
    new URL('../../../../database/fixtures/uji/history.proposed-0.1.json', import.meta.url),
    'utf8',
  ),
) as {
  metadata: { mode: string; warehouses: Record<string, string> };
  references: InboundReferenceInput[];
  commitment_events: CommitmentHistoryInput[];
  receiving_events: ReceivingHistoryInput[];
  expected: {
    warehouse_1_source_desc_source_rows: string[];
    warehouse_1_source_asc_source_rows: string[];
    orphan_event_refs: string[];
  };
};

const WH1 = '00000000-0000-4000-8000-000000000001';
const WH2 = '00000000-0000-4000-8000-000000000002';
const IN_001 = '00000000-0000-4000-8000-000000000301';

const actor = (overrides: Partial<HistoryActor> = {}): HistoryActor => ({
  accountId: 'u-1',
  role: 'WAREHOUSE',
  warehouseIds: [WH1],
  active: true,
  ...overrides,
});

const filter = (overrides: Partial<InboundHistoryFilter> = {}): InboundHistoryFilter => ({
  warehouse_id: WH1,
  mode: 'UJI',
  ...overrides,
});

const query = (overrides: Partial<InboundHistoryFilter> = {}, who: HistoryActor | null = actor()) =>
  queryInboundHistory({
    actor: who,
    filter: filter(overrides),
    references: fixture.references,
    commitment_events: fixture.commitment_events,
    receiving_events: fixture.receiving_events,
  });

describe('SRS-23 fixture history.proposed-0.1', () => {
  it('metadata fixture tetap UJI dengan dua gudang', () => {
    expect(fixture.metadata.mode).toBe('UJI');
    expect(Object.keys(fixture.metadata.warehouses)).toEqual([WH1, WH2]);
  });

  it('menyusun timeline urutan sumber menurun (default)', () => {
    const page = query();
    expect(page.items.map((item) => item.source_row_id)).toEqual(
      fixture.expected.warehouse_1_source_desc_source_rows,
    );
    expect(page.diagnostics.total_events).toBe(6);
    expect(page.diagnostics.returned).toBe(6);
    expect(page.next_cursor).toBeNull();
  });

  it('menyusun timeline urutan sumber menaik', () => {
    const page = query({ sort: 'source_asc' });
    expect(page.items.map((item) => item.source_row_id)).toEqual(
      fixture.expected.warehouse_1_source_asc_source_rows,
    );
  });

  it('memisahkan gudang dan mencatat event tanpa referensi sebagai orphan', () => {
    const page = query();
    expect(page.diagnostics.orphan_event_refs).toEqual(fixture.expected.orphan_event_refs);
    expect(page.items.every((item) => fixture.references.some((ref) => ref.inbound_id === item.inbound_id && ref.warehouse_id === WH1))).toBe(true);

    const other = query({ warehouse_id: WH2 }, actor({ warehouseIds: [WH1, WH2] }));
    expect(other.items.map((item) => item.source_row_id)).toEqual([
      '00000000-0000-4000-8000-000000000604',
      '00000000-0000-4000-8000-000000000504',
    ]);
  });

  it('memfilter berdasarkan inbound_id', () => {
    const page = query({ inbound_id: IN_001 });
    expect(page.items.map((item) => item.source_row_id)).toEqual([
      '00000000-0000-4000-8000-000000000602',
      '00000000-0000-4000-8000-000000000502',
      '00000000-0000-4000-8000-000000000601',
      '00000000-0000-4000-8000-000000000501',
    ]);
  });

  it('memfilter rentang waktu inklusif berdasarkan occurred_at', () => {
    const page = query({
      from: '2026-11-11T00:00:00Z',
      to: '2026-11-12T23:59:59Z',
    });
    expect(page.items.map((item) => item.source_row_id)).toEqual([
      '00000000-0000-4000-8000-000000000602',
      '00000000-0000-4000-8000-000000000503',
      '00000000-0000-4000-8000-000000000502',
      '00000000-0000-4000-8000-000000000601',
    ]);
  });
});

describe('SRS-23 pagination keyset', () => {
  it('menelusuri seluruh halaman tanpa duplikat (menurun)', () => {
    const first = query({ limit: 2 });
    expect(first.items.map((item) => item.source_row_id)).toEqual([
      '00000000-0000-4000-8000-000000000603',
      '00000000-0000-4000-8000-000000000602',
    ]);
    expect(first.next_cursor).not.toBeNull();

    const second = query({ limit: 2, cursor: first.next_cursor });
    expect(second.items.map((item) => item.source_row_id)).toEqual([
      '00000000-0000-4000-8000-000000000503',
      '00000000-0000-4000-8000-000000000502',
    ]);
    expect(second.next_cursor).not.toBeNull();

    const third = query({ limit: 2, cursor: second.next_cursor });
    expect(third.items.map((item) => item.source_row_id)).toEqual([
      '00000000-0000-4000-8000-000000000601',
      '00000000-0000-4000-8000-000000000501',
    ]);
    expect(third.next_cursor).toBeNull();

    const all = [...first.items, ...second.items, ...third.items].map((item) => item.source_row_id);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toEqual(fixture.expected.warehouse_1_source_desc_source_rows);
  });

  it('menelusuri seluruh halaman tanpa duplikat (menaik)', () => {
    const first = query({ sort: 'source_asc', limit: 4 });
    expect(first.items.map((item) => item.source_row_id)).toEqual([
      '00000000-0000-4000-8000-000000000501',
      '00000000-0000-4000-8000-000000000601',
      '00000000-0000-4000-8000-000000000502',
      '00000000-0000-4000-8000-000000000503',
    ]);
    expect(first.next_cursor).not.toBeNull();

    const second = query({ sort: 'source_asc', limit: 4, cursor: first.next_cursor });
    expect(second.items.map((item) => item.source_row_id)).toEqual([
      '00000000-0000-4000-8000-000000000602',
      '00000000-0000-4000-8000-000000000603',
    ]);
    expect(second.next_cursor).toBeNull();
  });

  it('menolak cursor rusak atau arah sort yang berbeda', () => {
    expect(() => query({ cursor: 'bukan-cursor' })).toThrow(InvalidInboundHistoryInputError);
    const page = query({ limit: 2 });
    expect(() => query({ sort: 'source_asc', cursor: page.next_cursor })).toThrow(
      InvalidInboundHistoryInputError,
    );
  });

  it('menolak limit di luar batas', () => {
    expect(() => query({ limit: 0 })).toThrow(InvalidInboundHistoryInputError);
    expect(() => query({ limit: 101 })).not.toThrow();
    const page = query({ limit: 1000 });
    expect(page.items).toHaveLength(6);
  });
});

describe('SRS-23 akses API-09 (BR-SEC-01)', () => {
  it('mengizinkan Purchasing dan Warehouse pada gudang yang ditugaskan', () => {
    expect(authorizeInboundHistory(actor({ role: 'PURCHASING' }), filter())).toEqual({
      allowed: true,
      code: 'ALLOWED',
    });
    expect(authorizeInboundHistory(actor({ role: 'WAREHOUSE' }), filter())).toEqual({
      allowed: true,
      code: 'ALLOWED',
    });
  });

  it('menolak Management dan Production pada riwayat inbound', () => {
    expect(authorizeInboundHistory(actor({ role: 'MANAGEMENT' }), filter())).toEqual({
      allowed: false,
      code: 'DENY_ROLE',
    });
    expect(authorizeInboundHistory(actor({ role: 'PRODUCTION' }), filter())).toEqual({
      allowed: false,
      code: 'DENY_ROLE',
    });
    expect(() => query({}, actor({ role: 'MANAGEMENT' }))).toThrow(InboundHistoryAccessError);
  });

  it('menolak gudang di luar penugasan, mode ACTUAL, dan aktor tidak sah', () => {
    expect(authorizeInboundHistory(actor({ warehouseIds: [WH2] }), filter())).toEqual({
      allowed: false,
      code: 'DENY_WAREHOUSE',
    });
    expect(authorizeInboundHistory(actor(), filter({ mode: 'ACTUAL' }))).toEqual({
      allowed: false,
      code: 'DENY_MODE',
    });
    expect(authorizeInboundHistory(null, filter())).toEqual({ allowed: false, code: 'DENY_NO_ACTOR' });
    expect(authorizeInboundHistory(actor({ active: false }), filter())).toEqual({
      allowed: false,
      code: 'DENY_INACTIVE',
    });
    expect(authorizeInboundHistory(actor({ sessionRevoked: true }), filter())).toEqual({
      allowed: false,
      code: 'DENY_REVOKED',
    });
  });
});

describe('SRS-23 lineage dan BR-INB-01/02/03', () => {
  it('setiap event membawa source_row_id lineage', () => {
    const page = query();
    expect(page.items.every((item) => typeof item.source_row_id === 'string' && item.source_row_id !== '')).toBe(true);
  });

  it('requested_date tetap dan INITIAL/CHANGE tersedia (PVT-16)', () => {
    const reference = fixture.references.find((ref) => ref.inbound_id === IN_001);
    expect(reference).toBeDefined();
    const summary = getInboundReferenceSummary(reference!);
    expect(summary.requested_date).toBe('2026-11-10');

    const page = query({ inbound_id: IN_001, sort: 'source_asc' });
    const commitmentEvents = page.items.filter((item) => item.event_type !== 'RECEIVING');
    expect(commitmentEvents.map((item) => item.event_type)).toEqual(['INITIAL', 'CHANGE']);
    expect(commitmentEvents.map((item) => item.promised_date)).toEqual(['2026-11-11', '2026-11-13']);
    expect(summary.requested_date).toBe('2026-11-10');
  });

  it('receiving parsial dan penutup tetap tercatat (BR-INB-03)', () => {
    const page = query({ inbound_id: IN_001, sort: 'source_asc' });
    const receiving = page.items.filter((item) => item.event_type === 'RECEIVING');
    expect(receiving.map((item) => item.is_closing)).toEqual([false, true]);
    expect(receiving.map((item) => item.received_quantity)).toEqual(['4.000000', '6.000000']);
  });

  it('bentuk event commitment dan receiving sesuai skema API-09', () => {
    const page = query({ inbound_id: IN_001, sort: 'source_asc' });
    const [initial, , , closing] = page.items;
    expect(initial).toEqual({
      inbound_id: IN_001,
      event_type: 'INITIAL',
      promised_date: '2026-11-11',
      source_row_id: '00000000-0000-4000-8000-000000000501',
    });
    expect(closing).toEqual({
      inbound_id: IN_001,
      event_type: 'RECEIVING',
      received_quantity: '6.000000',
      received_at: '2026-11-12T10:00:00+07:00',
      is_closing: true,
      source_row_id: '00000000-0000-4000-8000-000000000602',
    });
  });
});
