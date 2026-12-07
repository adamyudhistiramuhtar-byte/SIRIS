import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  InvalidInboundExceptionInputError,
  evaluateInboundException,
  evaluateInboundExceptions,
  projectInboundException,
  summarizeInboundExceptions,
  type CommitmentEventInput,
  type InboundExceptionInput,
  type ReceivingEventInput,
} from '../modules/exception/inbound-exception.js';

interface FixtureInbound {
  inbound_id: string;
  source_ref: string;
  requested_date: string;
  expected_quantity: string;
  uom: string;
  commitment_events: CommitmentEventInput[];
  receiving_events: ReceivingEventInput[];
  expected: { is_final: boolean; final_exceptions: string[]; open_overdue: boolean };
}

const fixture = JSON.parse(
  readFileSync(
    new URL('../../../../database/fixtures/uji/exception.proposed-0.1.json', import.meta.url),
    'utf8',
  ),
) as {
  metadata: { warehouse_id: string; mode: string };
  reference_date: string;
  inbounds: FixtureInbound[];
  expected_summary: {
    total: number;
    final: number;
    open: number;
    delivery_delay: string[];
    quantity_mismatch: string[];
    open_overdue: string[];
  };
};

const toInput = (inbound: FixtureInbound): InboundExceptionInput => ({
  inbound_id: inbound.inbound_id,
  requested_date: inbound.requested_date,
  expected_quantity: inbound.expected_quantity,
  commitment_events: inbound.commitment_events,
  receiving_events: inbound.receiving_events,
  as_of: fixture.reference_date,
});

describe('SRS-20 fixture exception.proposed-0.1', () => {
  it('metadata fixture tetap UJI dan memiliki tanggal acuan', () => {
    expect(fixture.metadata).toMatchObject({
      warehouse_id: '00000000-0000-4000-8000-000000000001',
      mode: 'UJI',
    });
    expect(fixture.reference_date).toBe('2026-11-14');
    expect(fixture.inbounds.length).toBeGreaterThanOrEqual(9);
  });

  it('evaluasi tiap inbound sesuai expected fixture', () => {
    for (const inbound of fixture.inbounds) {
      const evaluation = evaluateInboundException(toInput(inbound));
      expect(
        {
          inbound_id: evaluation.inbound_id,
          is_final: evaluation.is_final,
          final_exceptions: evaluation.final_exceptions,
          open_overdue: evaluation.open_overdue,
        },
        `inbound ${inbound.source_ref}`,
      ).toEqual({
        inbound_id: inbound.inbound_id,
        is_final: inbound.expected.is_final,
        final_exceptions: inbound.expected.final_exceptions,
        open_overdue: inbound.expected.open_overdue,
      });
    }
  });

  it('ringkasan per kategori menghitung inbound unik (AC-11)', () => {
    const evaluations = evaluateInboundExceptions(fixture.inbounds.map(toInput));
    expect(summarizeInboundExceptions(evaluations)).toEqual(fixture.expected_summary);
  });

  it('proyeksi API-06 hanya memuat empat field response', () => {
    const evaluation = evaluateInboundException(toInput(fixture.inbounds[0]));
    expect(projectInboundException(evaluation)).toEqual({
      inbound_id: evaluation.inbound_id,
      is_final: evaluation.is_final,
      final_exceptions: evaluation.final_exceptions,
      open_overdue: evaluation.open_overdue,
    });
    expect(Object.keys(projectInboundException(evaluation)).sort()).toEqual([
      'final_exceptions',
      'inbound_id',
      'is_final',
      'open_overdue',
    ]);
  });
});

describe('SRS-20 aturan evaluasi: overdue terbuka terpisah dari exception final', () => {
  it('penerimaan parsial tidak menghasilkan exception final walau jumlah cocok (PVT-08)', () => {
    const evaluation = evaluateInboundException(toInput(fixture.inbounds[8]));
    expect(evaluation.is_final).toBe(false);
    expect(evaluation.final_exceptions).toEqual([]);
    expect(evaluation.open_overdue).toBe(true);
    expect(evaluation.diagnostics.total_received).toBe('10.000000');
  });

  it('penutup invalid tidak dihitung sebagai final dan tetap overdue terbuka (PVT-23)', () => {
    const evaluation = evaluateInboundException(toInput(fixture.inbounds[5]));
    expect(evaluation.is_final).toBe(false);
    expect(evaluation.final_exceptions).toEqual([]);
    expect(evaluation.open_overdue).toBe(true);
    expect(evaluation.diagnostics.invalid_closing_refs).toEqual(['UJI-RCV-EXC-008']);
  });

  it('janji terakhir yang sah menentukan delay (BR-INB-02)', () => {
    const evaluation = evaluateInboundException(toInput(fixture.inbounds[7]));
    expect(evaluation.is_final).toBe(true);
    expect(evaluation.final_exceptions).toEqual([]);
    expect(evaluation.diagnostics.promised_date).toBe('2026-11-20');
    expect(evaluation.diagnostics.closing_date).toBe('2026-11-15');
  });

  it('satu inbound dapat memiliki dua exception final sekaligus (AC-11)', () => {
    const evaluation = evaluateInboundException(toInput(fixture.inbounds[3]));
    expect(evaluation.is_final).toBe(true);
    expect(evaluation.final_exceptions).toEqual(['delivery delay', 'quantity mismatch']);
  });

  it('overdue terbuka hanya bila melewati requested_date (BR-INB-01 immutable)', () => {
    const notYetOverdue = evaluateInboundException(toInput(fixture.inbounds[6]));
    expect(notYetOverdue.is_final).toBe(false);
    expect(notYetOverdue.open_overdue).toBe(false);

    const onDueDate = evaluateInboundException({
      ...toInput(fixture.inbounds[6]),
      as_of: '2026-11-20',
    });
    expect(onDueDate.open_overdue).toBe(false);

    const afterDueDate = evaluateInboundException({
      ...toInput(fixture.inbounds[6]),
      as_of: '2026-11-21',
    });
    expect(afterDueDate.open_overdue).toBe(true);
  });

  it('diagnostics menandai ketergantungan keputusan OD-06', () => {
    const evaluation = evaluateInboundException(toInput(fixture.inbounds[0]));
    expect(evaluation.diagnostics.pending_decisions).toContain('OD-06');
  });
});

describe('SRS-20 validasi input evaluasi', () => {
  it('menolak requested_date yang bukan tanggal sah', () => {
    const input = toInput(fixture.inbounds[0]);
    expect(() => evaluateInboundException({ ...input, requested_date: '2026-02-30' })).toThrow(
      InvalidInboundExceptionInputError,
    );
    expect(() => evaluateInboundException({ ...input, requested_date: '10/11/2026' })).toThrow(
      InvalidInboundExceptionInputError,
    );
  });

  it('menolak expected_quantity negatif atau non-numerik', () => {
    const input = toInput(fixture.inbounds[0]);
    expect(() => evaluateInboundException({ ...input, expected_quantity: '-1.000000' })).toThrow(
      InvalidInboundExceptionInputError,
    );
    expect(() => evaluateInboundException({ ...input, expected_quantity: 'abc' })).toThrow(
      InvalidInboundExceptionInputError,
    );
  });

  it('menolak received_at tanpa offset pada penutup', () => {
    const input = toInput(fixture.inbounds[0]);
    const receiving = input.receiving_events.map((event) =>
      event.is_closing ? { ...event, received_at: '2026-11-11T15:00:00' } : event,
    );
    expect(() => evaluateInboundException({ ...input, receiving_events: receiving })).toThrow(
      InvalidInboundExceptionInputError,
    );
  });

  it('menolak as_of yang bukan tanggal sah', () => {
    const input = toInput(fixture.inbounds[0]);
    expect(() => evaluateInboundException({ ...input, as_of: 'bukan-tanggal' })).toThrow(
      InvalidInboundExceptionInputError,
    );
  });
});
