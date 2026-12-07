import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createImportValidationService } from '../import-validation/index.js';
import type {
  ImportKind,
  ImportValidationInput,
  NormalizedValidationRow,
  ReferenceSnapshot,
} from '../import-validation/types.js';
import { reconcile } from '../reconciliation/reconciliation-engine.js';
import { computeIVar } from '../inventory-metrics/i-var.js';
import { calculateSupplierMetrics, type SupplierMetricsFixtureFile } from '../../features/supplier-metrics/index.js';

export type WorkbenchUc = `UC-${string}`;
export type WorkbenchRole = 'PURCHASING' | 'WAREHOUSE' | 'PRODUCTION' | 'MANAGEMENT';
type FixtureRow = { row_number: number; component?: string; normalized: Record<string, unknown> };
type NegativeFixtureCase = { case_id: string; description: string; normalized?: Record<string, unknown>; metadata_override?: Record<string, unknown>; expected_issue?: string };
type Fixture = {
  kind: ImportKind;
  contract_version: string;
  contract_status: string;
  metadata: Record<string, unknown>;
  rows: FixtureRow[];
  negative_cases?: NegativeFixtureCase[];
  open_decisions?: string[];
};
type WorkbenchRow = Record<string, unknown>;

const fixtureNames: Record<ImportKind, string> = {
  EXPECTED: 'expected.proposed-0.1.json',
  COMMITMENT: 'commitment.proposed-0.1.json',
  RECEIVING: 'receiving.proposed-0.1.json',
  STOCK: 'stock.proposed-0.1.json',
  COUNT: 'count.proposed-0.1.json',
};
const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../');
const allKinds = Object.keys(fixtureNames) as ImportKind[];
const warehouseId = '00000000-0000-4000-8000-000000000001';
const cutoffId = '00000000-0000-4000-8000-000000000002';
const rolePages: Record<WorkbenchRole, readonly string[]> = {
  PURCHASING: ['UC-01', 'UC-02', 'UC-04', 'UC-05', 'UC-06', 'UC-07', 'UC-08'],
  WAREHOUSE: ['UC-03', 'UC-04', 'UC-05', 'UC-07', 'UC-09', 'UC-10', 'UC-11', 'UC-12', 'UC-13', 'UC-14', 'UC-15'],
  PRODUCTION: ['UC-06'],
  MANAGEMENT: ['UC-08', 'UC-13', 'UC-14'],
};
const titles: Record<string, string> = {
  'UC-01': 'Impor Referensi Inbound', 'UC-02': 'Impor Janji Supplier', 'UC-03': 'Impor Penerimaan',
  'UC-04': 'Exception Inbound', 'UC-05': 'Pemberitahuan Inbound', 'UC-06': 'Referensi Material WO',
  'UC-07': 'Riwayat Inbound', 'UC-08': 'Metrik Supplier', 'UC-09': 'Impor Data Stok',
  'UC-10': 'Impor Hasil Hitung Fisik', 'UC-11': 'Arsip Bukti Kartu Stok', 'UC-12': 'Rekonsiliasi Stok',
  'UC-13': 'Riwayat Selisih Stok', 'UC-14': 'Metrik Persediaan', 'UC-15': 'Audit Proses',
};
const importUseCases: Record<string, ImportKind> = {
  'UC-01': 'EXPECTED', 'UC-02': 'COMMITMENT', 'UC-03': 'RECEIVING', 'UC-09': 'STOCK', 'UC-10': 'COUNT',
};
const viewOnly = new Set(['UC-11', 'UC-12']);

function readFixture(kind: ImportKind): Fixture {
  const path = resolve(repositoryRoot, 'database', 'fixtures', 'uji', fixtureNames[kind]);
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || !('rows' in parsed) || !Array.isArray(parsed.rows)) {
    throw new Error(`Fixture UJI ${kind} tidak valid.`);
  }
  return parsed as Fixture;
}

function rowsOf(fixture: Fixture): WorkbenchRow[] {
  return fixture.rows.map((row) => ({
    row_number: row.row_number,
    ...(row.component ? { component: row.component } : {}),
    ...row.normalized,
  }));
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export interface WorkbenchModel {
  ucId: string;
  title: string;
  mode: 'UJI';
  capability: string;
  source: string;
  contractStatus: string;
  openDecisions: readonly string[];
  columns: readonly string[];
  rows: readonly WorkbenchRow[];
  viewOnly: boolean;
  rowCount: number;
  auditEvents: readonly WorkbenchRow[];
  negativeCases: readonly { caseId: string; description: string; expectedIssue: string | null }[];
}

export function createUjiWorkbenchService() {
  const fixtures = Object.fromEntries(allKinds.map((kind) => [kind, readFixture(kind)])) as Record<ImportKind, Fixture>;
  const auditEvents: WorkbenchRow[] = [];
  const materials = new Map<string, { code: string; uom: string }>();
  const suppliers = new Set<string>();
  for (const row of fixtures.EXPECTED.rows) {
    const materialCode = asString(row.normalized.material_code);
    const supplierCode = asString(row.normalized.supplier_code);
    const uom = asString(row.normalized.uom);
    if (materialCode && uom) materials.set(materialCode, { code: materialCode, uom });
    if (supplierCode) suppliers.add(supplierCode);
  }
  for (const kind of ['STOCK', 'COUNT'] as const) {
    for (const row of fixtures[kind].rows) {
      const code = asString(row.normalized.material_code);
      const uom = asString(row.normalized.uom);
      if (code && uom && !materials.has(code)) materials.set(code, { code, uom });
    }
  }
  const snapshot: ReferenceSnapshot = {
    version: 'uji-fixtures/proposed-0.1',
    materials: [...materials.values()].map((value) => ({ ...value, warehouseId, mode: 'UJI' })),
    suppliers: [...suppliers].map((code) => ({ code, warehouseId, mode: 'UJI' })),
    expected: fixtures.EXPECTED.rows.map((row) => ({
      sourceRef: String(row.normalized.source_ref), committed: true, materialCode: String(row.normalized.material_code),
      uom: String(row.normalized.uom), warehouseId, mode: 'UJI',
    })),
    commitments: fixtures.COMMITMENT.rows.map((row) => ({
      inboundSourceRef: String(row.normalized.inbound_source_ref), eventRef: String(row.normalized.event_ref),
      eventType: row.normalized.event_type as 'INITIAL' | 'CHANGE', eventAt: String(row.normalized.event_at),
      committed: true, warehouseId, mode: 'UJI',
    })),
    cutoffs: [{ id: cutoffId, status: 'SIMULATED', warehouseId, mode: 'UJI' }],
  };
  const validator = createImportValidationService({ repository: { readReferenceSnapshot: async () => snapshot } });

  function stockCountResult() {
    const stockRows = fixtures.STOCK.rows;
    const countRows = fixtures.COUNT.rows;
    const result = reconcile({
      stock: { context: { warehouse_id: warehouseId, mode: 'UJI', cutoff_id: cutoffId }, lines: stockRows.map((row, index) => ({
        id: `UJI-STOCK-${index + 1}`, material_id: String(row.normalized.material_code), uom: String(row.normalized.uom),
        system_quantity: String(row.normalized.system_quantity),
      })) },
      count: { context: { warehouse_id: warehouseId, mode: 'UJI', cutoff_id: cutoffId }, lines: countRows.map((row, index) => ({
        id: `UJI-COUNT-${index + 1}`, material_id: String(row.normalized.material_code), uom: String(row.normalized.uom),
        is_counted: Boolean(row.normalized.is_counted), physical_quantity: row.normalized.physical_quantity as string | null,
      })) },
    });
    return result;
  }

  function getDataset(ucId: string): { rows: WorkbenchRow[]; columns: string[]; capability: string; source: string; contractStatus: string; openDecisions: string[] } {
    const kind = importUseCases[ucId];
    if (kind) {
      const fixture = fixtures[kind];
      const columns = fixture.rows.length ? Object.keys(fixture.rows[0].normalized) : [];
      return { rows: rowsOf(fixture), columns: ['row_number', ...columns], capability: 'UJI — Bisa dicoba', source: fixtureNames[kind], contractStatus: fixture.contract_status, openDecisions: fixture.open_decisions ?? [] };
    }
    switch (ucId) {
      case 'UC-04':
        return { rows: [
          { id: 'UJI-CANDIDATE-EXC-01', inbound_ref: 'UJI-IN-001', candidate: 'Perlu peninjauan', rule_status: 'PROPOSED', source: 'Fixture EXPECTED/COMMITMENT UJI' },
        ], columns: ['id', 'inbound_ref', 'candidate', 'rule_status', 'source'], capability: 'UJI — Aturan masih PROPOSED', source: 'Kandidat tampilan; tidak menghitung keterlambatan atau mismatch', contractStatus: 'PROPOSED', openDecisions: ['Aturan exception dan ambang keterlambatan belum disahkan.'] };
      case 'UC-05':
        return { rows: [], columns: ['kategori', 'status', 'referensi'], capability: 'UJI — Sumber data belum tersedia', source: 'Belum ada kontrak notifikasi UJI', contractStatus: 'OPEN', openDecisions: ['Kategori dan pemicu notifikasi perlu keputusan domain.'] };
      case 'UC-06':
        return { rows: [
          { work_order_ref: 'UJI-WO-001', material_code: 'UJI-MAT-01', required_quantity: '4.000000', uom: 'KG', data_status: 'SINTETIS UJI' },
          { work_order_ref: 'UJI-WO-002', material_code: 'UJI-MAT-02', required_quantity: '1.500000', uom: 'L', data_status: 'SINTETIS UJI' },
        ], columns: ['work_order_ref', 'material_code', 'required_quantity', 'uom', 'data_status'], capability: 'UJI — Simulasi', source: 'Referensi sintetis; bukan data WO aktual', contractStatus: 'PROPOSED', openDecisions: ['Sumber dan kontrak referensi WO belum tersedia.'] };
      case 'UC-07': {
        const expected = fixtures.EXPECTED.rows.map((row) => row.normalized);
        const commitments = fixtures.COMMITMENT.rows.map((row) => row.normalized);
        const grouped = new Map<string, WorkbenchRow>();
        for (const inbound of expected) grouped.set(String(inbound.source_ref), { inbound_ref: inbound.source_ref, material_code: inbound.material_code, supplier_code: inbound.supplier_code, uom: inbound.uom, requested_date: inbound.requested_date, expected_quantity: inbound.expected_quantity, events: [] as WorkbenchRow[] });
        for (const event of commitments) {
          const entry = grouped.get(String(event.inbound_source_ref));
          if (entry) (entry.events as WorkbenchRow[]).push({ event_ref: event.event_ref, event_type: event.event_type, promised_date: event.promised_date, event_at: event.event_at });
        }
        return { rows: [...grouped.values()], columns: ['inbound_ref', 'material_code', 'supplier_code', 'requested_date', 'expected_quantity', 'events'], capability: 'UJI — Bisa dicoba', source: 'Fixture EXPECTED dan COMMITMENT UJI', contractStatus: 'PROPOSED', openDecisions: ['Aturan urutan resmi event masih OPEN; tampilan tidak menggantikan requested_date.'] };
      }
      case 'UC-08': {
        const fixturePath = resolve(repositoryRoot, 'database', 'fixtures', 'uji', 'supplier_metrics.uji-0.1.json');
        const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as SupplierMetricsFixtureFile;
        const metrics = calculateSupplierMetrics(fixture, fixture.fixture_version);
        const rows = [
          ...Object.values(metrics.metrics).map((metric) => ({ ...metric, run_id: `UJI-SUPPLIER-METRICS-${metrics.fixture_version}` })),
          ...metrics.s_fill.map((metric) => ({ ...metric, run_id: `UJI-SUPPLIER-METRICS-${metrics.fixture_version}` })),
        ];
        return { rows, columns: ['metric', 'value', 'unit', 'numerator', 'denominator', 'excluded_count', 'decision_status', 'run_id'], capability: 'UJI — Metrik kandidat', source: 'Supplier metrics engine + supplier_metrics.uji-0.1.json', contractStatus: fixture.contract_status, openDecisions: ['Perhitungan mengikuti oracle kandidat UJI; keputusan eligibility metrik masih OPEN.'] };
      }
      case 'UC-11':
        return { rows: [{ evidence_id: 'UJI-EVIDENCE-001', stock_ref: 'UJI-SRC-STK-001', target: 'stock_snapshot_id', status: 'METADATA UJI — konten tidak tersedia', access: 'view-only' }], columns: ['evidence_id', 'stock_ref', 'target', 'status', 'access'], capability: 'UJI — Hanya lihat', source: 'Metadata contoh sintetis; tidak ada file/storage key', contractStatus: 'PROPOSED', openDecisions: ['Target evidence mengikuti keputusan D-03; retrieval belum diaktifkan.'] };
      case 'UC-12': {
        const result = stockCountResult();
        return { rows: result.ok ? result.lines.map((line) => ({ ...line, run_id: 'UJI-RUN-STOCK-COUNT-001', source_status: 'SIMULASI SINTETIS' })) : [{ status: result.code, source_status: 'SIMULASI UJI DITOLAK' }], columns: ['material_id', 'status', 'system_quantity', 'physical_quantity', 'variance', 'run_id'], capability: 'UJI — Hanya lihat', source: 'Engine rekonsiliasi + fixture STOCK/COUNT UJI', contractStatus: 'PROPOSED', openDecisions: ['Tidak menyimpan run dan tidak melakukan mutasi domain.'] };
      }
      case 'UC-13': {
        const result = stockCountResult();
        return { rows: result.ok ? [{ run_id: 'UJI-RUN-STOCK-COUNT-001', cutoff_id: cutoffId, status: 'CONTOH SIMULASI SINTETIS', line_count: result.lines.length, source: 'Fixture STOCK/COUNT + reconciliation engine' }] : [], columns: ['run_id', 'cutoff_id', 'status', 'line_count', 'source'], capability: 'UJI — Simulasi', source: 'Contoh sintetis; tidak menyatakan run historis tersimpan', contractStatus: 'PROPOSED', openDecisions: ['Penyimpanan dan pemilihan run terbaru belum tersedia.'] };
      }
      case 'UC-14': {
        const reconciliation = stockCountResult();
        const metrics = reconciliation.ok ? computeIVar([{ run_id: 'UJI-RUN-STOCK-COUNT-001', cutoff_id: cutoffId, rule_version: reconciliation.rule_version, lines: reconciliation.lines.map((line) => ({ material_id: line.material_id, status: line.status, variance: line.variance, system_quantity: line.system_quantity, physical_quantity: line.physical_quantity })) }]) : null;
        const rows = metrics && metrics.ok ? metrics.runs.flatMap((run) => [
          ...run.items.map((item) => ({ run_id: run.run_id, material_id: item.material_id, i_var: item.i_var, status: 'KANDIDAT UJI' })),
          ...run.excluded.map((item) => ({ run_id: run.run_id, material_id: item.material_id, i_var: null, status: item.status })),
        ]) : [];
        return { rows, columns: ['run_id', 'material_id', 'i_var', 'status'], capability: 'UJI — Metrik kandidat', source: 'I-VAR dari hasil engine rekonsiliasi sintetis', contractStatus: 'PROPOSED', openDecisions: ['Pemilihan latest run dan metrik lintas run masih OPEN.'] };
      }
      case 'UC-15':
        return { rows: auditEvents.map((event) => ({ ...event })), columns: ['event_id', 'action', 'use_case', 'batch_id', 'role', 'mode', 'occurred_at'], capability: 'UJI — Audit simulasi', source: 'Event dibentuk oleh aksi validasi pada sesi backend ini', contractStatus: 'UJI', openDecisions: ['Audit UJI ini in-memory dan terhapus saat reset/restart; bukan audit production.'] };
      default:
        return { rows: [], columns: [], capability: 'UJI — Sumber data belum tersedia', source: 'Tidak ada dataset', contractStatus: 'OPEN', openDecisions: [] };
    }
  }

  async function validateImport(kind: ImportKind, scenario: 'valid' | 'negative' = 'valid', role: WorkbenchRole = 'PURCHASING', negativeCaseId?: string): Promise<unknown> {
    const fixture = fixtures[kind];
    const rows: NormalizedValidationRow[] = fixture.rows.map((row) => ({ rowNumber: row.row_number, component: row.component, normalized: row.normalized })) as unknown as NormalizedValidationRow[];
    let metadata = fixture.metadata;
    let selectedNegative: NegativeFixtureCase | undefined;
    if (scenario === 'negative') {
      const cases = fixture.negative_cases ?? [];
      const preferred = kind === 'EXPECTED' ? 'MISSING_REFERENCE'
        : kind === 'COMMITMENT' ? 'MISSING_REFERENCE'
          : kind === 'RECEIVING' ? 'INVALID_FILE'
            : kind === 'STOCK' ? 'MISSING_REFERENCE' : 'NOT_COUNTED_VALUE';
      selectedNegative = (negativeCaseId ? cases.find((item) => item.case_id === negativeCaseId) : undefined)
        ?? cases.find((item) => item.expected_issue === preferred) ?? cases.find((item) => item.normalized);
      if (!selectedNegative) throw new Error(`Fixture ${kind} tidak menyediakan skenario negatif normalized.`);
      if (selectedNegative.normalized) rows.push({ rowNumber: Math.max(...rows.map((row) => row.rowNumber)) + 1, component: kind === 'STOCK' ? 'balance' : 'file', normalized: selectedNegative.normalized } as unknown as NormalizedValidationRow);
      if (selectedNegative.metadata_override) metadata = { ...metadata, ...selectedNegative.metadata_override };
    }
    const batchId = `UJI-BATCH-${kind}-PROPOSED-001`;
    const sourceHash = createHash('sha256').update(JSON.stringify({ kind, scenario, metadata, rows })).digest('hex');
    const input: ImportValidationInput = {
      batchId, kind, warehouseId, mode: 'UJI', contractVersion: fixture.contract_version,
      sourceHash, metadata: metadata as ImportValidationInput['metadata'],
      rows, validationVersion: 'srs34-business/proposed-0.1', referenceSnapshot: snapshot,
    };
    const result = await validator.validate(input);
    auditEvents.unshift({
      event_id: `UJI-AUDIT-${auditEvents.length + 1}`, action: 'VALIDATE_IMPORT', use_case: useCaseForKind(kind),
      batch_id: batchId, role, mode: 'UJI', occurred_at: new Date().toISOString(),
      issue_count: result.issues.length,
    });
    return { ...result, scenario, selected_case: selectedNegative ?? null, structural_validation: 'NOT RUN — fixture normalized; structural adapter PR #27 belum terintegrasi pada develop.' };
  }

  function model(ucId: string): WorkbenchModel {
    const dataset = getDataset(ucId);
    const kind = importUseCases[ucId];
    const negativeCases = kind ? (fixtures[kind].negative_cases ?? []).map((item) => ({
      caseId: item.case_id, description: item.description, expectedIssue: item.expected_issue ?? null,
    })) : [];
    return {
      ucId, title: titles[ucId] ?? ucId, mode: 'UJI', capability: dataset.capability,
      source: dataset.source, contractStatus: dataset.contractStatus, openDecisions: dataset.openDecisions,
      columns: dataset.columns, rows: dataset.rows, viewOnly: viewOnly.has(ucId), rowCount: dataset.rows.length,
      auditEvents: ucId === 'UC-15' ? dataset.rows : [], negativeCases,
    };
  }

  function reset(): { status: 'RESET'; clearedAuditEvents: number } {
    const clearedAuditEvents = auditEvents.length;
    auditEvents.splice(0, auditEvents.length);
    return { status: 'RESET', clearedAuditEvents };
  }

  return { model, validateImport, reset, canAccess: (role: WorkbenchRole, ucId: string) => rolePages[role]?.includes(ucId) ?? false };
}

function useCaseForKind(kind: ImportKind): string {
  return kind === 'EXPECTED' ? 'UC-01' : kind === 'COMMITMENT' ? 'UC-02' : kind === 'RECEIVING' ? 'UC-03' : kind === 'STOCK' ? 'UC-09' : 'UC-10';
}
