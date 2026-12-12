import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DuplicateInboundContextError,
  ReceivingHistoryStore,
  importReceivingRows,
  parseReceivedAt,
  validateNormalizedReceivingRow,
  type InboundReceivingContext,
  type ReceivingSourceRow,
} from '../modules/receiving/receiving-events.js';

const fixture = JSON.parse(
  readFileSync(
    new URL('../../../../database/fixtures/uji/receiving.proposed-0.1.json', import.meta.url),
    'utf8',
  ),
) as {
  metadata: { warehouse_id: string; mode: string };
  rows: ReceivingSourceRow[];
  negative_cases: Array<{
    case_id: string;
    description: string;
    normalized: Record<string, unknown>;
    expected_issue: string;
  }>;
};

const inboundContext: InboundReceivingContext = {
  inbound_source_ref: 'UJI-IN-001',
  requested_date: '2026-11-10',
  uom: 'KG',
};

const toSourceRow = (row_number: number, normalized: Record<string, unknown>): ReceivingSourceRow => ({
  row_number,
  normalized,
});

describe('SRS-19 fixture receiving.proposed-0.1', () => {
  it('metadata fixture tetap UJI dan tidak berubah maknanya', () => {
    expect(fixture.metadata).toMatchObject({
      warehouse_id: '00000000-0000-4000-8000-000000000001',
      mode: 'UJI',
    });
  });

  it('menerima penerimaan parsial lalu penutup sah pada urutan source', () => {
    const result = importReceivingRows([inboundContext], fixture.rows);

    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.applied).toHaveLength(2);
    expect(result.idempotent).toHaveLength(0);

    const history = result.histories.find((h) => h.inbound_source_ref === 'UJI-IN-001');
    expect(history).toBeDefined();
    expect(history?.requested_date).toBe('2026-11-10');
    expect(history?.uom).toBe('KG');
    expect(history?.events.map((e) => e.event_ref)).toEqual(['UJI-RCV-001', 'UJI-RCV-002']);
    expect(history?.events.map((e) => e.is_closing)).toEqual([false, true]);
    expect(history?.closed).toBe(true);
    expect(history?.events[1]?.closing_reference).toBe('UJI-CLOSE-001');
    expect(history?.events[1]?.received_at_epoch_ms).toBe(Date.parse('2026-11-12T03:00:00Z'));
  });
});

describe('SRS-19 aturan domain receiving: parsial, penutup, dan event setelah penutup', () => {
  it('penerimaan parsial tidak menutup inbound', () => {
    const store = new ReceivingHistoryStore([inboundContext]);
    const partial = store.apply(1, {
      inbound_source_ref: 'UJI-IN-001',
      event_ref: 'UJI-RCV-001',
      received_quantity: '4.000000',
      uom: 'KG',
      received_at: '2026-11-11T09:00:00+07:00',
      is_closing: false,
      closing_reference: null,
    });

    expect(partial.status).toBe('APPLIED');
    expect(partial.ok).toBe(true);
    expect(store.isClosed('UJI-IN-001')).toBe(false);
    expect(partial.history.closed).toBe(false);
  });

  it('menerima beberapa parsial lalu menutup pada event berikutnya', () => {
    const store = new ReceivingHistoryStore([inboundContext]);

    const first = store.apply(1, {
      inbound_source_ref: 'UJI-IN-001',
      event_ref: 'UJI-RCV-001',
      received_quantity: '4.000000',
      uom: 'KG',
      received_at: '2026-11-11T09:00:00+07:00',
      is_closing: false,
      closing_reference: null,
    });
    const second = store.apply(2, {
      inbound_source_ref: 'UJI-IN-001',
      event_ref: 'UJI-RCV-002',
      received_quantity: '2.000000',
      uom: 'KG',
      received_at: '2026-11-12T08:00:00+07:00',
      is_closing: false,
      closing_reference: null,
    });
    const closing = store.apply(3, {
      inbound_source_ref: 'UJI-IN-001',
      event_ref: 'UJI-RCV-003',
      received_quantity: '6.000000',
      uom: 'KG',
      received_at: '2026-11-13T08:00:00+07:00',
      is_closing: true,
      closing_reference: 'UJI-CLOSE-002',
    });

    expect(first.status).toBe('APPLIED');
    expect(second.status).toBe('APPLIED');
    expect(closing.status).toBe('APPLIED');
    expect(store.isClosed('UJI-IN-001')).toBe(true);
    expect(closing.history.events.map((e) => e.event_ref)).toEqual([
      'UJI-RCV-001',
      'UJI-RCV-002',
      'UJI-RCV-003',
    ]);
  });

  it('menolak penutup tanpa closing_reference yang sah (UJI-RCV-NEG-01)', () => {
    const negative = fixture.negative_cases.find((c) => c.case_id === 'UJI-RCV-NEG-01');
    expect(negative).toBeDefined();

    const result = importReceivingRows(
      [{ inbound_source_ref: 'UJI-IN-002', requested_date: '2026-11-10', uom: 'L' }],
      [toSourceRow(3, negative!.normalized)],
    );

    expect(result.ok).toBe(false);
    expect(result.issues[0]).toMatchObject({ code: 'INVALID_CLOSING', field: 'closing_reference' });
  });

  it('menolak UOM berbeda dari referensi inbound tanpa konversi otomatis (UJI-RCV-NEG-02)', () => {
    const negative = fixture.negative_cases.find((c) => c.case_id === 'UJI-RCV-NEG-02');
    expect(negative).toBeDefined();

    const result = importReceivingRows([inboundContext], [toSourceRow(4, negative!.normalized)]);

    expect(result.ok).toBe(false);
    expect(result.issues[0]).toMatchObject({ code: 'INVALID_FILE', field: 'uom' });
  });

  it('menolak event baru setelah inbound ditutup (EVENT_AFTER_CLOSING)', () => {
    const store = new ReceivingHistoryStore([inboundContext]);
    const closing = store.apply(2, {
      inbound_source_ref: 'UJI-IN-001',
      event_ref: 'UJI-RCV-002',
      received_quantity: '5.000000',
      uom: 'KG',
      received_at: '2026-11-12T10:00:00+07:00',
      is_closing: true,
      closing_reference: 'UJI-CLOSE-001',
    });

    expect(closing.status).toBe('APPLIED');
    const afterClosing = store.apply(3, {
      inbound_source_ref: 'UJI-IN-001',
      event_ref: 'UJI-RCV-003',
      received_quantity: '1.000000',
      uom: 'KG',
      received_at: '2026-11-14T10:00:00+07:00',
      is_closing: false,
      closing_reference: null,
    });

    expect(afterClosing.status).toBe('REJECTED');
    expect(afterClosing.issues[0]).toMatchObject({ code: 'EVENT_AFTER_CLOSING' });
  });

  it('retry identik setelah penutup tetap idempotent tanpa menambah histori', () => {
    const store = new ReceivingHistoryStore([inboundContext]);
    const first = store.apply(2, {
      inbound_source_ref: 'UJI-IN-001',
      event_ref: 'UJI-RCV-002',
      received_quantity: '5.000000',
      uom: 'KG',
      received_at: '2026-11-12T10:00:00+07:00',
      is_closing: true,
      closing_reference: 'UJI-CLOSE-001',
    });
    const retry = store.apply(2, {
      inbound_source_ref: 'UJI-IN-001',
      event_ref: 'UJI-RCV-002',
      received_quantity: '5.000000',
      uom: 'KG',
      received_at: '2026-11-12T10:00:00+07:00',
      is_closing: true,
      closing_reference: 'UJI-CLOSE-001',
    });

    expect(first.status).toBe('APPLIED');
    expect(retry.status).toBe('IDEMPOTENT');
    expect(retry.issues).toEqual([]);
    expect(retry.history.events).toHaveLength(1);
    expect(store.isClosed('UJI-IN-001')).toBe(true);
  });
});

describe('SRS-19 validasi bentuk receiving', () => {
  it('menolak received_quantity negatif atau non-numerik', () => {
    const validated = validateNormalizedReceivingRow(1, {
      inbound_source_ref: 'UJI-IN-001',
      event_ref: 'UJI-RCV-001',
      received_quantity: '-1.000000',
      uom: 'KG',
      received_at: '2026-11-11T09:00:00+07:00',
      is_closing: false,
      closing_reference: null,
    });
    expect(validated.ok).toBe(false);
    if (!validated.ok) expect(validated.issues[0]?.code).toBe('INVALID_FILE');

    const validatedTwo = validateNormalizedReceivingRow(1, {
      inbound_source_ref: 'UJI-IN-001',
      event_ref: 'UJI-RCV-001',
      received_quantity: 'abc',
      uom: 'KG',
      received_at: '2026-11-11T09:00:00+07:00',
      is_closing: false,
      closing_reference: null,
    });
    expect(validatedTwo.ok).toBe(false);
    if (!validatedTwo.ok) expect(validatedTwo.issues[0]?.code).toBe('INVALID_FILE');
  });

  it('menolak received_at tanpa offset atau dengan tanggal kalender tidak sah', () => {
    expect(parseReceivedAt('2026-11-10T08:00:00')).toBeNull();
    expect(parseReceivedAt('2026-02-30T10:00:00+07:00')).toBeNull();
    expect(parseReceivedAt('2026-13-01T10:00:00+07:00')).toBeNull();
    expect(parseReceivedAt('2026-11-10T24:00:00+07:00')).toBeNull();
    expect(parseReceivedAt('2026-11-10T08:00:00+15:00')).toBeNull();
    expect(parseReceivedAt('2026-11-10T08:00:00+14:30')).toBeNull();
    expect(parseReceivedAt('2024-02-29T10:00:00+07:00')).not.toBeNull();
    expect(parseReceivedAt('2026-02-28T10:00:00-05:00')).not.toBeNull();
  });

  it('menolak context inbound duplikat pada constructor store', () => {
    const context: InboundReceivingContext = {
      inbound_source_ref: 'UJI-IN-001',
      requested_date: '2026-11-10',
      uom: 'KG',
    };
    expect(() => new ReceivingHistoryStore([context, context])).toThrow(DuplicateInboundContextError);
  });
});
