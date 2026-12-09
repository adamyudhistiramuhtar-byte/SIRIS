// Layar rekonsiliasi (UC-12, SRS-67). Murni dan tanpa efek samping: mengubah body RunDetail
// (DOC-09 API-14, bentuk PROPOSED dari PR #59) menjadi baris tampilan.
// Batas yang dijaga:
// - Selisih (variance) hanya ada pada MATCHED dan DISCREPANCY. Selisih yang tidak ada ditampilkan
//   "Tidak dihitung", tidak pernah diganti 0.
// - Fisik "0.000000" yang dihitung adalah angka sah (DISCREPANCY), berbeda dari NOT_COUNTED
//   (physical_quantity null, ditampilkan "Tidak ada").
// - Angka desimal dikirim sebagai string dan ditampilkan apa adanya, tanpa pembulatan.
// - Penolakan konteks menolak seluruh run (HTTP 422 usulan): tidak ada baris parsial.
// - Sumber data fixture SIMULATED. Tidak ada pernyataan bahwa ini data backend.

import type {
  ReconciliationRejectCodeDto,
  ReconciliationRunDetailDto,
  ReconciliationStatusDto,
} from '@siris/contracts';

export const RECONCILIATION_STATUSES: readonly ReconciliationStatusDto[] = [
  'MATCHED',
  'DISCREPANCY',
  'COUNT_MISSING',
  'NOT_COUNTED',
  'STOCK_MISSING',
  'UOM_MISMATCH',
];

export const STATUS_LABELS: Record<ReconciliationStatusDto, string> = {
  MATCHED: 'Sesuai',
  DISCREPANCY: 'Selisih',
  COUNT_MISSING: 'Hitungan tidak ada',
  NOT_COUNTED: 'Belum dihitung',
  STOCK_MISSING: 'Stok tidak ada',
  UOM_MISMATCH: 'Satuan berbeda',
};

export type StatusVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

/** Warna hanya pelengkap; makna disampaikan oleh label teks status. */
export const STATUS_VARIANTS: Record<ReconciliationStatusDto, StatusVariant> = {
  MATCHED: 'success',
  DISCREPANCY: 'warning',
  COUNT_MISSING: 'danger',
  NOT_COUNTED: 'neutral',
  STOCK_MISSING: 'danger',
  UOM_MISMATCH: 'danger',
};

export const REJECTION_MESSAGES: Record<ReconciliationRejectCodeDto, string> = {
  WAREHOUSE_MISMATCH: 'Gudang data stok dan data hitungan berbeda.',
  MODE_MISMATCH: 'Mode data stok dan data hitungan berbeda.',
  CUTOFF_MISMATCH: 'Cutoff data stok dan data hitungan berbeda.',
  CUTOFF_UNVERIFIED: 'Cutoff belum dapat diverifikasi. Mode ACTUAL masih ditahan.',
  AMBIGUOUS_PAIR: 'Satu material muncul lebih dari sekali pada satu sisi, sehingga pasangannya ambigu.',
  NOT_COUNTED_VALUE: 'Baris yang ditandai belum dihitung membawa nilai fisik. Nilai itu ditolak, tidak dibuang.',
  INVALID_FILE: 'Berkas atau data masukan tidak valid.',
};

export interface ReconciliationRow {
  kind: 'line';
  materialId: string;
  status: ReconciliationStatusDto;
  systemQuantity: string | null;
  physicalQuantity: string | null;
  stockUom: string | null;
  countUom: string | null;
  variance: string | null;
}

export interface ReconciliationRejection {
  kind: 'rejected';
  code: ReconciliationRejectCodeDto;
  message: string;
}

export type ReconciliationItem = ReconciliationRow | ReconciliationRejection;

/** Run tanpa baris menghasilkan daftar kosong (tampil kosong, bukan error). */
export function toRows(detail: ReconciliationRunDetailDto): ReconciliationRow[] {
  return detail.lines.map((line) => ({
    kind: 'line' as const,
    materialId: line.material_id,
    status: line.status,
    systemQuantity: line.system_quantity,
    physicalQuantity: line.physical_quantity,
    stockUom: line.stock_uom,
    countUom: line.count_uom,
    variance: line.variance,
  }));
}

export function rejection(code: ReconciliationRejectCodeDto): ReconciliationRejection {
  return { kind: 'rejected', code, message: REJECTION_MESSAGES[code] };
}

/** Kuantitas dengan satuannya. Nilai yang tidak ada ditampilkan "Tidak ada", bukan 0. */
export function quantityText(value: string | null, uom: string | null): string {
  if (value === null) return 'Tidak ada';
  return uom === null ? value : `${value} ${uom}`;
}

/** Selisih hanya bila dikirim. Tidak ada selisih berarti "Tidak dihitung", bukan 0. */
export function varianceText(row: Pick<ReconciliationRow, 'variance'>): string {
  return row.variance ?? 'Tidak dihitung';
}

export function summarizeStatuses(
  rows: readonly Pick<ReconciliationRow, 'status'>[],
): Record<ReconciliationStatusDto, number> {
  const counts = Object.fromEntries(RECONCILIATION_STATUSES.map((status) => [status, 0])) as Record<
    ReconciliationStatusDto,
    number
  >;
  for (const row of rows) counts[row.status] += 1;
  return counts;
}
