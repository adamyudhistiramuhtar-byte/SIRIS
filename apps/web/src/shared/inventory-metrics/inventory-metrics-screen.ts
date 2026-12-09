// Layar metrik persediaan (UC-14, SRS-67). Murni dan tanpa efek samping: mengubah hasil service
// metrik (bentuk PROPOSED dari PR #60) menjadi kelompok tampilan.
// Batas yang dijaga:
// - AMBIGUOUS_ORDER: urutan commit belum dapat dipastikan. Run terbaru tidak dipilih sendiri dan
//   tidak ada angka yang ditampilkan.
// - insufficient_data atau percent null ditampilkan "Data tidak cukup", bukan 0%. percent 0 adalah
//   angka sah dan ditampilkan 0%.
// - percent tidak dibulatkan: aturan pembulatan belum diputuskan dan tidak ditetapkan di sini.
// - Bentuk data ini belum sama dengan DOC-09 InventoryMetric (API-16). Pemetaannya masih OPEN.
// - Sumber data fixture SIMULATED. Tidak ada pernyataan bahwa ini data backend.

import type {
  InventoryMetricsScreenDto,
  MetricLineStatusDto,
  RatioMetricDto,
} from '@siris/contracts';

export const EXCLUSION_LABELS: Record<Exclude<MetricLineStatusDto, 'MATCHED' | 'DISCREPANCY'>, string> = {
  COUNT_MISSING: 'Hitungan tidak ada',
  NOT_COUNTED: 'Belum dihitung',
  STOCK_MISSING: 'Stok tidak ada',
  UOM_MISMATCH: 'Satuan berbeda',
};

export const AMBIGUOUS_ORDER_TEXT =
  'Urutan commit belum dapat dipastikan. Run terbaru tidak dipilih dan angka tidak ditampilkan.';
export const INSUFFICIENT_TEXT = 'Data tidak cukup';

export interface IVarView {
  insufficient: boolean;
  items: { materialId: string; value: string }[];
  excluded: { materialId: string; label: string }[];
}

export interface MetricsGroupView {
  kind: 'group';
  cutoffId: string;
  ruleVersion: string;
  ambiguousOrder: boolean;
  latestRunId: string | null;
  historyRunIds: string[];
  iVar: IVarView | null;
  iExact: string | null;
  iCover: string | null;
}

/** "1 dari 3 (33.333333333333336%)": angka mentah, tanpa pembulatan. */
export function ratioText(ratio: RatioMetricDto): string {
  if (ratio.insufficient_data || ratio.percent === null) return INSUFFICIENT_TEXT;
  return `${ratio.numerator} dari ${ratio.denominator} (${ratio.percent}%)`;
}

/** Hasil kosong (tidak ada run pada scope) menghasilkan daftar kosong: tampil kosong, bukan error. */
export function toGroups(screen: InventoryMetricsScreenDto): MetricsGroupView[] {
  return screen.groups.map((group) => {
    const ambiguousOrder = group.status === 'AMBIGUOUS_ORDER';
    return {
      kind: 'group' as const,
      cutoffId: group.cutoff_id,
      ruleVersion: group.rule_version,
      ambiguousOrder,
      latestRunId: ambiguousOrder ? null : group.latest_run_id,
      historyRunIds: [...group.history_run_ids],
      iVar:
        ambiguousOrder || group.i_var === null
          ? null
          : {
              insufficient: group.i_var.insufficient_data,
              items: group.i_var.items.map((item) => ({ materialId: item.material_id, value: item.i_var })),
              excluded: group.i_var.excluded.map((item) => ({
                materialId: item.material_id,
                label: EXCLUSION_LABELS[item.status],
              })),
            },
      iExact: ambiguousOrder || group.exact_cover === null ? null : ratioText(group.exact_cover.i_exact),
      iCover: ambiguousOrder || group.exact_cover === null ? null : ratioText(group.exact_cover.i_cover),
    };
  });
}
