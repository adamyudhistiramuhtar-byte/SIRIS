import { describe, expect, it } from 'vitest';
import type { ReconciliationRunDetailDto } from '@siris/contracts';
import reconciliationFixture from '../../../../database/fixtures/uji/reconciliation-screen.proposed-0.1.json';
import {
  REJECTION_MESSAGES,
  RECONCILIATION_STATUSES,
  STATUS_LABELS,
  quantityText,
  rejection,
  summarizeStatuses,
  toRows,
  varianceText,
} from '../shared/reconciliation/reconciliation-screen';

// SRS-67: layar rekonsiliasi (UC-12). Data fixture SIMULATED dari PR #59, bukan data backend.
// Tes ini hanya memeriksa pemetaan murni dan aturan tampilan. Tidak ada API yang dipanggil.

const detail = reconciliationFixture.screens.run_detail.body as unknown as ReconciliationRunDetailDto;
const emptyDetail = reconciliationFixture.screens.run_detail_empty.body as unknown as ReconciliationRunDetailDto;

describe('rekonsiliasi: pemetaan fixture SIMULATED', () => {
  it('fixture berlabel SIMULATED dan mode UJI', () => {
    expect(reconciliationFixture.data_label).toBe('SIMULATED');
    expect(reconciliationFixture.mode).toBe('UJI');
  });

  it('memetakan seluruh baris dan keenam status', () => {
    const rows = toRows(detail);
    expect(rows).toHaveLength(7);
    const counts = summarizeStatuses(rows);
    expect(counts).toEqual({
      MATCHED: 1,
      DISCREPANCY: 2,
      COUNT_MISSING: 1,
      NOT_COUNTED: 1,
      STOCK_MISSING: 1,
      UOM_MISMATCH: 1,
    });
    for (const status of RECONCILIATION_STATUSES) expect(STATUS_LABELS[status].length).toBeGreaterThan(0);
  });

  it('run tanpa baris menjadi daftar kosong, bukan error', () => {
    expect(toRows(emptyDetail)).toEqual([]);
  });

  it('selisih hanya ada pada status sah dan tidak pernah diganti 0', () => {
    for (const row of toRows(detail)) {
      if (row.status === 'MATCHED' || row.status === 'DISCREPANCY') {
        expect(row.variance, row.status).not.toBeNull();
      } else {
        expect(row.variance, row.status).toBeNull();
        expect(varianceText(row), row.status).toBe('Tidak dihitung');
      }
    }
  });

  it('fisik 0 yang dihitung adalah angka sah, berbeda dari belum dihitung', () => {
    const rows = toRows(detail);
    const zero = rows.find((row) => row.physicalQuantity === '0.000000');
    expect(zero?.status).toBe('DISCREPANCY');
    expect(quantityText(zero?.physicalQuantity ?? null, zero?.countUom ?? null)).toBe('0.000000 PCS');
    const notCounted = rows.find((row) => row.status === 'NOT_COUNTED');
    expect(notCounted?.physicalQuantity).toBeNull();
    expect(quantityText(notCounted?.physicalQuantity ?? null, notCounted?.countUom ?? null)).toBe('Tidak ada');
  });

  it('angka desimal ditampilkan apa adanya tanpa pembulatan', () => {
    expect(quantityText('7.250000', 'KG')).toBe('7.250000 KG');
    expect(varianceText({ variance: '-2.750000' })).toBe('-2.750000');
  });

  it('setiap kode tolak fixture punya pesan dan menolak seluruh run', () => {
    for (const item of reconciliationFixture.screens.context_rejections) {
      const code = item.expected_error.code as keyof typeof REJECTION_MESSAGES;
      expect(REJECTION_MESSAGES[code], code).toBeTruthy();
      expect(item.expected_error.http_status).toBe(422);
    }
    const result = rejection('WAREHOUSE_MISMATCH');
    expect(result.kind).toBe('rejected');
    expect(result.message).toContain('Gudang');
  });
});
