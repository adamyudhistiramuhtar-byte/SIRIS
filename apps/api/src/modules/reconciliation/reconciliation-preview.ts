import type {
  CountLineInput,
  ReconciliationContext,
  ReconciliationInput,
  StockLineInput,
} from './reconciliation-engine.js';

/**
 * Pembentuk input rekonsiliasi UJI dari dua fixture kontrak SRS-37.
 *
 * Batas:
 * - Hanya membentuk input; perhitungan tetap milik `reconcile()` yang murni.
 * - `material_code` dari sumber dipetakan ke id master melalui resolver yang
 *   disuntikkan. Bila satu kode tidak dapat dipetakan, hasilnya fail-closed
 *   (`MISSING_REFERENCE`) dan tidak ada angka yang dikarang.
 * - `warehouse_id` konteks diambil dari scope gudang yang sudah diotorisasi,
 *   bukan dari anotasi fixture sintetis (sama seperti alur staging impor).
 * - Tidak ada penyimpanan run/line dan tidak ada pemilihan latest run.
 */
export interface StockFixtureRow {
  row_number: number;
  normalized: { material_code: string; uom: string; system_quantity: string };
}

export interface CountFixtureRow {
  row_number: number;
  normalized: {
    material_code: string;
    uom: string;
    is_counted: boolean;
    physical_quantity: string | null;
  };
}

export interface StockFixture {
  metadata: { warehouse_id: string; mode: 'UJI' | 'ACTUAL'; cutoff_id: string };
  rows: StockFixtureRow[];
}

export interface CountFixture {
  metadata: { warehouse_id: string; mode: 'UJI' | 'ACTUAL'; cutoff_id: string };
  rows: CountFixtureRow[];
}

export type MaterialIdResolver = (code: string) => string | null;

export type ReconciliationPreviewInput =
  | { ok: true; input: ReconciliationInput }
  | { ok: false; code: 'MISSING_REFERENCE'; material_code: string };

function stockContext(fixture: StockFixture, warehouseId: string): ReconciliationContext {
  return { warehouse_id: warehouseId, mode: fixture.metadata.mode, cutoff_id: fixture.metadata.cutoff_id };
}

function countContext(fixture: CountFixture, warehouseId: string): ReconciliationContext {
  return { warehouse_id: warehouseId, mode: fixture.metadata.mode, cutoff_id: fixture.metadata.cutoff_id };
}

export function buildReconciliationPreviewInput(
  stock: StockFixture,
  count: CountFixture,
  warehouseId: string,
  resolveMaterialId: MaterialIdResolver,
): ReconciliationPreviewInput {
  const stockLines: StockLineInput[] = [];
  for (const row of stock.rows) {
    const materialId = resolveMaterialId(row.normalized.material_code);
    if (materialId === null) return { ok: false, code: 'MISSING_REFERENCE', material_code: row.normalized.material_code };
    stockLines.push({
      id: `stock-row-${row.row_number}`,
      material_id: materialId,
      uom: row.normalized.uom,
      system_quantity: row.normalized.system_quantity,
    });
  }

  const countLines: CountLineInput[] = [];
  for (const row of count.rows) {
    const materialId = resolveMaterialId(row.normalized.material_code);
    if (materialId === null) return { ok: false, code: 'MISSING_REFERENCE', material_code: row.normalized.material_code };
    countLines.push({
      id: `count-row-${row.row_number}`,
      material_id: materialId,
      uom: row.normalized.uom,
      is_counted: row.normalized.is_counted,
      physical_quantity: row.normalized.physical_quantity,
    });
  }

  return {
    ok: true,
    input: {
      stock: { context: stockContext(stock, warehouseId), lines: stockLines },
      count: { context: countContext(count, warehouseId), lines: countLines },
    },
  };
}
