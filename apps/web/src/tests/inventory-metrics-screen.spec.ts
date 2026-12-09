import { describe, expect, it } from 'vitest';
import type { InventoryMetricsScreenDto } from '@siris/contracts';
import metricsFixture from '../../../../database/fixtures/uji/inventory-metrics-screen.proposed-0.1.json';
import {
  AMBIGUOUS_ORDER_TEXT,
  INSUFFICIENT_TEXT,
  ratioText,
  toGroups,
} from '../shared/inventory-metrics/inventory-metrics-screen';

// SRS-67: layar metrik persediaan (UC-14). Data fixture SIMULATED dari PR #60, bukan data backend.
// Tes ini hanya memeriksa pemetaan murni dan aturan tampilan. Tidak ada API yang dipanggil.

const screen = metricsFixture.screens.metrics_result.body as unknown as InventoryMetricsScreenDto;
const emptyScreen = metricsFixture.screens.metrics_empty.body as unknown as InventoryMetricsScreenDto;

describe('metrik persediaan: pemetaan fixture SIMULATED', () => {
  it('fixture berlabel SIMULATED dan mode UJI', () => {
    expect(metricsFixture.data_label).toBe('SIMULATED');
    expect(metricsFixture.mode).toBe('UJI');
  });

  it('hasil kosong menjadi daftar kosong, bukan error', () => {
    expect(toGroups(emptyScreen)).toEqual([]);
  });

  it('AMBIGUOUS_ORDER tidak memilih run terbaru dan tidak menampilkan angka', () => {
    const groups = toGroups(screen);
    const ambiguous = groups.find((group) => group.ambiguousOrder);
    expect(ambiguous).toBeDefined();
    expect(ambiguous?.latestRunId).toBeNull();
    expect(ambiguous?.iVar).toBeNull();
    expect(ambiguous?.iExact).toBeNull();
    expect(ambiguous?.iCover).toBeNull();
    expect(AMBIGUOUS_ORDER_TEXT).toContain('tidak dipilih');
    // Riwayat tetap ada dan tidak ditimpa.
    expect(ambiguous?.historyRunIds.length).toBe(2);
  });

  it('persen tidak dibulatkan dan data tidak cukup bukan 0', () => {
    expect(ratioText({ numerator: 1, denominator: 3, percent: 33.333333333333336, insufficient_data: false })).toBe(
      '1 dari 3 (33.333333333333336%)',
    );
    expect(ratioText({ numerator: 0, denominator: 0, percent: null, insufficient_data: true })).toBe(
      INSUFFICIENT_TEXT,
    );
    // percent 0 adalah angka sah.
    expect(ratioText({ numerator: 0, denominator: 2, percent: 0, insufficient_data: false })).toBe('0 dari 2 (0%)');
    // insufficient_data menang walau percent terisi.
    expect(ratioText({ numerator: 1, denominator: 1, percent: 100, insufficient_data: true })).toBe(
      INSUFFICIENT_TEXT,
    );
  });

  it('kelompok OK memetakan I-VAR, material tidak dihitung, dan rasio', () => {
    const [first, , third] = toGroups(screen);
    expect(first.ambiguousOrder).toBe(false);
    expect(first.iVar?.items).toHaveLength(3);
    expect(first.iVar?.excluded.map((item) => item.label)).toEqual(['Belum dihitung', 'Stok tidak ada']);
    expect(first.iExact).toBe('1 dari 3 (33.333333333333336%)');
    expect(first.iCover).toBe('3 dari 4 (75%)');
    expect(third.iVar?.insufficient).toBe(true);
    expect(third.iExact).toBe(INSUFFICIENT_TEXT);
    expect(third.iCover).toBe('0 dari 2 (0%)');
  });
});
