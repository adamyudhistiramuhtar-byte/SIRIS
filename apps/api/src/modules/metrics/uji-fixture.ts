import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRepositoryRoot } from '../../config/env.js';
import type { SupplierMetricsFixtureFile } from '../../features/supplier-metrics/index.js';
import type { IVarLineInput, IVarRunInput } from '../inventory-metrics/i-var.js';
import type { CountFixture, StockFixture } from '../reconciliation/reconciliation-preview.js';

/**
 * Pembaca fixture metrik UJI dari `database/fixtures/uji`.
 *
 * Fixture ini adalah data sintetis berlabel UJI, bukan data operasional mitra dan
 * bukan sumber ACTUAL. Pembaca hanya membaca berkas referensi UJI yang sudah ada
 * di repositori; tidak menulis, tidak mengarang angka, dan tidak menjalankan
 * penulisan domain. Kegagalan membaca fixture dilempar sebagai error agar route
 * fail-closed, bukan mengembalikan angka kosong yang menyesatkan.
 */
const FIXTURE_DIRECTORY = resolve(
  findRepositoryRoot(dirname(fileURLToPath(import.meta.url))),
  'database/fixtures/uji',
);

const cache = new Map<string, unknown>();

function readFixture<T>(fileName: string): T {
  const cached = cache.get(fileName);
  if (cached !== undefined) return cached as T;
  const parsed = JSON.parse(readFileSync(resolve(FIXTURE_DIRECTORY, fileName), 'utf8')) as T;
  cache.set(fileName, parsed);
  return parsed;
}

export interface SupplierMetricsFixture extends SupplierMetricsFixtureFile {
  oracle_version: string;
  warehouse_id: string;
}

export interface InventoryMetricsFixture {
  mode: 'UJI';
  status: string;
  runs: Array<IVarRunInput & { lines: Array<IVarLineInput & { material_code: string }> }>;
}

export function readSupplierMetricsFixture(): SupplierMetricsFixture {
  return readFixture<SupplierMetricsFixture>('supplier_metrics.uji-0.1.json');
}

export function readInventoryMetricsFixture(): InventoryMetricsFixture {
  return readFixture<InventoryMetricsFixture>('i-var.uji.proposed-0.1.json');
}

export function readStockFixture(): StockFixture {
  return readFixture<StockFixture>('stock.proposed-0.1.json');
}

export function readCountFixture(): CountFixture {
  return readFixture<CountFixture>('count.proposed-0.1.json');
}
