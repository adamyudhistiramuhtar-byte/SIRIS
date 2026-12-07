import { computeValidationFingerprint } from './fingerprint.js';
import { findDuplicateGroups } from './duplicate-detection.js';
import { buildIssue, orderIssues } from './issue-builder.js';
import { snapshotReferenceResolver } from './reference-resolver.js';
import type {
  BusinessValidationIssue,
  DecisionStatus,
  ImportKind,
  ImportReferenceResolver,
  ImportValidationInput,
  ImportValidationRepository,
  ImportValidationResult,
  LookupResult,
  NormalizedRowsByKind,
  ReferenceLookupContext,
  ReferenceSnapshot,
  ValidationScope,
} from './types.js';

const SUPPORTED_CONTRACT_VERSION = 'proposed-0.1';

// This allowlist is only a fail-closed boundary guard. Required fields, types,
// decimal/date parsing and COUNT structure remain owned by FixtureSourceAdapter.
const normalizedFields: Record<ImportKind, readonly string[]> = {
  EXPECTED: ['source_ref', 'material_code', 'supplier_code', 'uom', 'requested_date', 'expected_quantity'],
  COMMITMENT: ['inbound_source_ref', 'event_ref', 'event_type', 'promised_date', 'event_at'],
  RECEIVING: ['inbound_source_ref', 'event_ref', 'received_quantity', 'uom', 'received_at', 'is_closing', 'closing_reference'],
  STOCK: ['material_code', 'uom', 'system_quantity'],
  COUNT: ['material_code', 'uom', 'is_counted', 'physical_quantity'],
};

const metadataFields = [
  'kind', 'warehouse_id', 'mode', 'contract_version', 'source_name', 'source_reference', 'source_timezone', 'cutoff_id',
];

const emptySnapshot: ReferenceSnapshot = {
  version: 'no-reference-snapshot',
  materials: [],
  suppliers: [],
  expected: [],
  commitments: [],
  cutoffs: [],
};

export interface ImportValidationServiceDependencies {
  repository: ImportValidationRepository;
  referenceResolver?: ImportReferenceResolver;
}

export class ReferenceSnapshotUnavailableError extends Error {
  constructor() {
    super('Snapshot referensi tidak tersedia untuk validasi.');
    this.name = 'ReferenceSnapshotUnavailableError';
  }
}

function objectRecord(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function referenceCode(result: LookupResult<unknown>): string | null {
  switch (result.status) {
    case 'NOT_FOUND':
    case 'NOT_COMMITTED': return 'MISSING_REFERENCE';
    case 'WAREHOUSE_MISMATCH': return 'WAREHOUSE_MISMATCH';
    case 'MODE_MISMATCH': return 'MODE_MISMATCH';
    case 'AMBIGUOUS': return 'AMBIGUOUS_PAIR';
    case 'FOUND': return null;
  }
}

function referenceMessage(code: string): string {
  switch (code) {
    case 'WAREHOUSE_MISMATCH': return 'Referensi tidak berada pada gudang batch.';
    case 'MODE_MISMATCH': return 'Referensi tidak berada pada mode batch.';
    case 'AMBIGUOUS_PAIR': return 'Referensi memiliki lebih dari satu kandidat pada scope batch.';
    default: return 'Referensi yang diwajibkan tidak tersedia atau belum committed pada scope UJI.';
  }
}

function snapshotForFingerprint(snapshot: ReferenceSnapshot | undefined): ReferenceSnapshot {
  return snapshot ?? emptySnapshot;
}

export function createImportValidationService(dependencies: ImportValidationServiceDependencies) {
  const resolver = dependencies.referenceResolver ?? snapshotReferenceResolver;

  async function validate<K extends ImportKind>(input: ImportValidationInput<K>): Promise<ImportValidationResult> {
    const scope: ValidationScope = { warehouseId: input.warehouseId, mode: input.mode };
    const lookupContext: ReferenceLookupContext = {
      batchId: input.batchId,
      kind: input.kind,
      warehouseId: input.warehouseId,
      mode: input.mode,
    };
    let snapshot = input.referenceSnapshot;
    if (!snapshot && input.mode === 'UJI') {
      try {
        snapshot = await dependencies.repository.readReferenceSnapshot(lookupContext);
      } catch {
        throw new ReferenceSnapshotUnavailableError();
      }
    }
    const referenceSnapshot = snapshotForFingerprint(snapshot);
    const issues: BusinessValidationIssue[] = [];

    const addIssue = (issue: {
      code: string;
      severity?: 'ERROR' | 'WARNING';
      decisionStatus?: DecisionStatus;
      message: string;
      reason: string;
      rowNumbers?: readonly number[];
      field?: string;
      businessKey?: string;
      businessKeyValue?: string;
      component?: string;
      diagnosticOrigin?: 'CURRENT_BATCH' | 'COMMITTED_SNAPSHOT';
    }): void => {
      issues.push(buildIssue({
        batchId: input.batchId,
        kind: input.kind,
        warehouseId: input.warehouseId,
        mode: input.mode,
        ...issue,
        severity: issue.severity ?? 'ERROR',
        decisionStatus: issue.decisionStatus ?? 'PROPOSED',
      }));
    };

    if (input.mode !== 'UJI') {
      addIssue({ code: 'MODE_MISMATCH', message: 'Validasi Fase A hanya menerima mode UJI.', reason: 'ACTUAL belum diaktifkan.' });
    }
    if (input.contractVersion !== SUPPORTED_CONTRACT_VERSION) {
      addIssue({ code: 'INVALID_FILE', field: 'contract_version', message: 'Versi kontrak tidak didukung oleh validator Fase A.', reason: 'Hanya kontrak UJI proposed-0.1 yang dibatasi untuk fase ini.' });
    }
    if (referenceSnapshot.version.trim().length === 0) {
      addIssue({ code: 'MISSING_REFERENCE', message: 'Versi snapshot referensi tidak tersedia.', reason: 'Snapshot referensi harus memiliki versi eksplisit.' });
    }
    if (input.metadata.kind !== input.kind) {
      addIssue({ code: 'INVALID_FILE', field: 'kind', message: 'Jenis metadata tidak sama dengan jenis batch.', reason: 'Konteks batch dan metadata harus konsisten.' });
    }
    if (input.metadata.warehouse_id !== input.warehouseId) {
      addIssue({ code: 'WAREHOUSE_MISMATCH', field: 'warehouse_id', message: 'Gudang metadata tidak sama dengan gudang batch.', reason: 'Semua baris harus berada pada scope gudang batch.' });
    }
    if (input.metadata.mode !== input.mode) {
      addIssue({ code: 'MODE_MISMATCH', field: 'mode', message: 'Mode metadata tidak sama dengan mode batch.', reason: 'Mode harus eksplisit dan konsisten.' });
    }
    if (input.metadata.contract_version !== input.contractVersion) {
      addIssue({ code: 'INVALID_FILE', field: 'contract_version', message: 'Versi kontrak metadata tidak sama dengan versi batch.', reason: 'Konteks kontrak harus konsisten.' });
    }

    for (const key of Object.keys(input.metadata)) {
      if (!metadataFields.includes(key)) {
        addIssue({ code: 'INVALID_FILE', field: key, message: 'Metadata memuat field kontrak yang belum dikenal.', reason: 'Field kontrak baru harus ditinjau sebelum digunakan.' });
      }
    }

    if (!input.batchId || !input.sourceHash || !input.validationVersion) {
      addIssue({ code: 'INVALID_FILE', message: 'Konteks validasi batch tidak lengkap.', reason: 'Batch, source hash, dan versi validator wajib eksplisit.' });
    }
    if (input.rows.length === 0) {
      addIssue({ code: 'INVALID_FILE', message: 'Batch tidak memiliki baris normalized.', reason: 'Validator bisnis membutuhkan minimal satu baris hasil normalisasi.' });
    }

    const rowRecords: Array<{ rowNumber: number; component: string; normalized: Record<string, unknown> }> = [];
    for (const row of input.rows) {
      const normalized = objectRecord(row.normalized);
      const component = row.component ?? 'file';
      if (!Number.isSafeInteger(row.rowNumber) || row.rowNumber < 1 || !normalized) {
        addIssue({ code: 'INVALID_FILE', rowNumbers: [row.rowNumber], component, message: 'Baris normalized tidak dapat diproses.', reason: 'Batas menerima hasil structural validation saja.' });
        continue;
      }
      const unknownFields = Object.keys(normalized).filter((field) => !normalizedFields[input.kind].includes(field));
      if (unknownFields.length > 0) {
        addIssue({ code: 'INVALID_FILE', rowNumbers: [row.rowNumber], component, message: 'Baris memuat field kontrak yang belum dikenal.', reason: 'Field kontrak baru harus ditinjau sebelum digunakan.' });
        continue;
      }
      rowRecords.push({ rowNumber: row.rowNumber, component, normalized });
    }

    const resolveIssue = (result: LookupResult<unknown>, rowNumber: number, field: string): string | null => {
      const code = referenceCode(result);
      if (!code) return null;
      addIssue({
        code,
        rowNumbers: [rowNumber],
        field,
        message: referenceMessage(code),
        reason: 'Lookup dibatasi ke snapshot dengan gudang dan mode batch.',
      });
      return code;
    };

    const checkCutoff = (): void => {
      const cutoffId = typeof input.metadata.cutoff_id === 'string' ? input.metadata.cutoff_id : '';
      if (!cutoffId) {
        addIssue({ code: 'INVALID_FILE', field: 'cutoff_id', message: 'Batch STOCK/COUNT membutuhkan cutoff UJI.', reason: 'DOC-08 mewajibkan cutoff_id untuk STOCK dan COUNT.' });
        return;
      }
      const result = resolver.findCutoff(referenceSnapshot, cutoffId, scope);
      if (resolveIssue(result, 1, 'cutoff_id')) return;
      if (result.status === 'FOUND' && result.value.status !== 'SIMULATED') {
        addIssue({ code: 'CUTOFF_MISMATCH', field: 'cutoff_id', message: 'Cutoff UJI harus berstatus SIMULATED.', reason: 'Keputusan D-02 menetapkan UJI=SIMULATED.', decisionStatus: 'ACCEPTED' });
      }
    };

    const checkMaterial = (code: string | null, uom: string | null, rowNumber: number): void => {
      if (!code) return;
      const result = resolver.findMaterial(referenceSnapshot, code, scope);
      if (resolveIssue(result, rowNumber, 'material_code')) return;
      if (result.status === 'FOUND' && uom && result.value.uom !== uom) {
        addIssue({ code: 'INVALID_FILE', rowNumbers: [rowNumber], field: 'uom', severity: 'WARNING', decisionStatus: 'SOURCE REQUIRED', message: 'UOM belum dapat dipastikan terhadap mapping sumber yang disetujui.', reason: 'Kode canonical UOM dan pemetaan header masih memerlukan sumber/keputusan.' });
      }
    };

    if (input.kind === 'EXPECTED') {
      const rows = rowRecords.map((row) => ({ ...row, payload: row.normalized as unknown as NormalizedRowsByKind['EXPECTED'] }));
      for (const row of rows) {
        checkMaterial(row.payload.material_code, row.payload.uom, row.rowNumber);
        resolveIssue(resolver.findSupplier(referenceSnapshot, row.payload.supplier_code, scope), row.rowNumber, 'supplier_code');
      }
      for (const duplicate of findDuplicateGroups(rows, (row) => row.payload.source_ref)) {
        addIssue({
          code: 'DUPLICATE_SOURCE', severity: 'WARNING', decisionStatus: 'SOURCE REQUIRED',
          rowNumbers: duplicate.rows.map((row) => row.rowNumber), businessKey: 'source_ref', businessKeyValue: duplicate.key,
          component: duplicate.rows[0]?.component,
          message: 'Kandidat kunci EXPECTED berulang pada batch UJI; belum dinyatakan sebagai data sumber tidak valid.',
          reason: 'Grain EXPECTED/source_ref masih SOURCE REQUIRED; temuan hanya untuk review kontrak.',
        });
      }
    }

    if (input.kind === 'COMMITMENT') {
      const rows = rowRecords.map((row) => ({ ...row, payload: row.normalized as unknown as NormalizedRowsByKind['COMMITMENT'] }));
      const byInbound = new Map<string, typeof rows>();
      for (const row of rows) {
        resolveIssue(resolver.findCommittedExpected(referenceSnapshot, row.payload.inbound_source_ref, scope), row.rowNumber, 'inbound_source_ref');
        const group = byInbound.get(row.payload.inbound_source_ref) ?? [];
        group.push(row);
        byInbound.set(row.payload.inbound_source_ref, group);
      }
      for (const duplicate of findDuplicateGroups(rows, (row) => JSON.stringify([row.payload.inbound_source_ref, row.payload.event_ref]))) {
        addIssue({
          code: 'DUPLICATE_SOURCE', severity: 'WARNING', decisionStatus: 'PROPOSED', rowNumbers: duplicate.rows.map((row) => row.rowNumber),
          diagnosticOrigin: 'CURRENT_BATCH',
          businessKey: 'inbound_source_ref+event_ref', businessKeyValue: duplicate.key,
          component: duplicate.rows[0]?.component,
          message: 'Kandidat kunci event COMMITMENT berulang pada batch UJI; temuan tidak memblokir batch.',
          reason: 'Aturan event_ref unik per inbound masih berada pada kontrak proposed-0.1.',
        });
      }
      for (const [inboundSourceRef, inboundRows] of byInbound) {
        const committed = resolver.findCommittedCommitments(referenceSnapshot, inboundSourceRef, scope);
        if (committed.status !== 'FOUND' && committed.status !== 'NOT_FOUND' && committed.status !== 'NOT_COMMITTED') {
          resolveIssue(committed as LookupResult<unknown>, inboundRows[0]?.rowNumber ?? 1, 'inbound_source_ref');
        }
        const committedEventRefs = new Set(committed.status === 'FOUND' ? committed.value.map((event) => event.eventRef) : []);
        const committedConflicts = new Map<string, typeof inboundRows>();
        for (const row of inboundRows) {
          if (!committedEventRefs.has(row.payload.event_ref)) continue;
          const key = JSON.stringify([row.payload.inbound_source_ref, row.payload.event_ref]);
          const group = committedConflicts.get(key) ?? [];
          group.push(row);
          committedConflicts.set(key, group);
        }
        for (const [key, rowsWithCommittedDuplicate] of committedConflicts) {
          addIssue({
            code: 'DUPLICATE_SOURCE', severity: 'WARNING', decisionStatus: 'PROPOSED',
            diagnosticOrigin: 'COMMITTED_SNAPSHOT',
            rowNumbers: rowsWithCommittedDuplicate.map((row) => row.rowNumber),
            businessKey: 'inbound_source_ref+event_ref', businessKeyValue: key,
            component: rowsWithCommittedDuplicate[0]?.component,
            message: 'Kandidat event COMMITMENT sudah ditemukan pada snapshot committed; temuan tidak memblokir batch.',
            reason: 'Keunikan event_ref per inbound masih PROPOSED; snapshot hanya membuktikan event committed yang tersedia pada scope ini.',
          });
        }
        const committedInitials = committed.status === 'FOUND'
          ? committed.value.filter((event) => event.eventType === 'INITIAL')
          : [];
        const batchInitials = inboundRows.filter((row) => row.payload.event_type === 'INITIAL');
        const allInitials = [
          ...committedInitials.map((event) => ({ at: event.eventAt, rowNumber: 0 })),
          ...batchInitials.map((row) => ({ at: row.payload.event_at, rowNumber: row.rowNumber })),
        ];
        for (const row of inboundRows.filter((candidate) => candidate.payload.event_type === 'CHANGE')) {
          if (allInitials.length === 0) {
            addIssue({ code: 'INVALID_FILE', rowNumbers: [row.rowNumber], field: 'event_type', message: 'CHANGE tidak memiliki INITIAL committed atau dalam batch.', reason: 'Validator tidak menyintesis event INITIAL yang hilang.' });
          } else {
            const changeAt = Date.parse(row.payload.event_at);
            const earliestInitial = Math.min(...allInitials.map((initial) => Date.parse(initial.at)).filter(Number.isFinite));
            if (Number.isFinite(changeAt) && Number.isFinite(earliestInitial) && changeAt < earliestInitial) {
              addIssue({ code: 'INVALID_FILE', rowNumbers: [row.rowNumber], field: 'event_at', message: 'Timestamp CHANGE mendahului INITIAL pada konteks UJI.', reason: 'Timestamp ber-offset tersedia; timestamp yang tidak tersedia tidak disintesis.' });
            }
          }
        }
        const orderedRows = [...inboundRows].sort((left, right) => left.rowNumber - right.rowNumber);
        let previousAt: number | null = null;
        for (const row of orderedRows) {
          const currentAt = Date.parse(row.payload.event_at);
          if (Number.isFinite(currentAt) && previousAt !== null && currentAt < previousAt) {
            addIssue({ code: 'INVALID_FILE', rowNumbers: [row.rowNumber], field: 'event_at', message: 'Urutan timestamp event tidak konsisten dengan urutan sumber UJI.', reason: 'event_at tersedia untuk memeriksa urutan pada kontrak proposed-0.1.' });
            break;
          }
          if (Number.isFinite(currentAt)) previousAt = currentAt;
        }
      }
    }

    if (input.kind === 'RECEIVING') {
      const rows = rowRecords.map((row) => ({ ...row, payload: row.normalized as unknown as NormalizedRowsByKind['RECEIVING'] }));
      for (const row of rows) {
        const expected = resolver.findCommittedExpected(referenceSnapshot, row.payload.inbound_source_ref, scope);
        if (resolveIssue(expected, row.rowNumber, 'inbound_source_ref')) continue;
        if (expected.status === 'FOUND') {
          if (expected.value.uom && row.payload.uom !== expected.value.uom) {
            addIssue({ code: 'INVALID_FILE', rowNumbers: [row.rowNumber], field: 'uom', message: 'UOM RECEIVING tidak sama dengan UOM inbound UJI.', reason: 'Konversi UOM otomatis tidak diaktifkan.' });
          }
        }
        // Defensive boundary assertion: FixtureSourceAdapter also checks presence structurally.
        if (row.payload.is_closing && (typeof row.payload.closing_reference !== 'string' || row.payload.closing_reference.trim().length === 0)) {
          addIssue({ code: 'INVALID_CLOSING', rowNumbers: [row.rowNumber], field: 'closing_reference', message: 'Receiving penutup membutuhkan closing_reference.', reason: 'Validator memeriksa keberadaan referensi saja; bukti penutup OD-06 belum diverifikasi.' });
        }
      }
      for (const duplicate of findDuplicateGroups(rows, (row) => JSON.stringify([row.payload.inbound_source_ref, row.payload.event_ref]))) {
        addIssue({
          code: 'DUPLICATE_SOURCE', severity: 'WARNING', decisionStatus: 'PROPOSED', rowNumbers: duplicate.rows.map((row) => row.rowNumber),
          businessKey: 'inbound_source_ref+event_ref', businessKeyValue: duplicate.key,
          component: duplicate.rows[0]?.component,
          message: 'Kandidat kunci event RECEIVING berulang pada batch UJI; temuan tidak memblokir batch.',
          reason: 'Aturan event_ref unik per inbound masih berada pada kontrak proposed-0.1.',
        });
      }
    }

    if (input.kind === 'STOCK') {
      checkCutoff();
      const rows = rowRecords.map((row) => ({ ...row, payload: row.normalized as unknown as NormalizedRowsByKind['STOCK'] }));
      for (const row of rows) checkMaterial(row.payload.material_code, row.payload.uom, row.rowNumber);
      const byMaterial = new Map<string, typeof rows>();
      for (const row of rows) {
        const group = byMaterial.get(row.payload.material_code) ?? [];
        group.push(row);
        byMaterial.set(row.payload.material_code, group);
      }
      for (const [materialCode, group] of byMaterial) {
        const uoms = new Set(group.map((row) => row.payload.uom));
        if (uoms.size > 1) {
          addIssue({
            code: 'AMBIGUOUS_PAIR', decisionStatus: 'ACCEPTED', rowNumbers: group.map((row) => row.rowNumber),
            businessKey: 'material_code', businessKeyValue: materialCode,
            component: group[0]?.component,
            message: 'Material STOK memiliki lebih dari satu UOM dalam satu sisi UJI.',
            reason: 'Keputusan D-04 menolak pasangan material/UOM ambigu tanpa konversi atau penjumlahan.',
          });
        }
      }
      for (const duplicate of findDuplicateGroups(rows, (row) => JSON.stringify([row.payload.material_code, row.payload.uom]))) {
        addIssue({
          code: 'DUPLICATE_SOURCE', severity: 'WARNING', decisionStatus: 'PROPOSED', rowNumbers: duplicate.rows.map((row) => row.rowNumber),
          businessKey: 'material_code+uom', businessKeyValue: duplicate.key,
          component: duplicate.rows[0]?.component,
          message: 'Kandidat business key saldo STOK berulang pada batch UJI; temuan tidak memblokir batch.',
          reason: 'Kunci baris sumber STOCK dan komponen lintas file masih SOURCE REQUIRED.',
        });
      }
    }

    if (input.kind === 'COUNT') {
      checkCutoff();
      const rows = rowRecords.map((row) => ({ ...row, payload: row.normalized as unknown as NormalizedRowsByKind['COUNT'] }));
      for (const row of rows) {
        checkMaterial(row.payload.material_code, row.payload.uom, row.rowNumber);
        // Reassert the COUNT cross-field business invariant; do not parse or coerce the quantity here.
        if (row.payload.is_counted === true && row.payload.physical_quantity === null) {
          addIssue({ code: 'INVALID_FILE', rowNumbers: [row.rowNumber], field: 'physical_quantity', message: 'COUNT yang sudah dihitung harus memiliki physical_quantity.', reason: 'Null tidak diubah menjadi nol.' });
        }
        if (row.payload.is_counted === false && row.payload.physical_quantity !== null) {
          addIssue({ code: 'NOT_COUNTED_VALUE', rowNumbers: [row.rowNumber], field: 'physical_quantity', message: 'COUNT yang belum dihitung harus memiliki physical_quantity null.', reason: 'Nilai fisik terisi tidak dipertahankan saat is_counted=false.' });
        }
      }
      for (const duplicate of findDuplicateGroups(rows, (row) => JSON.stringify([row.payload.material_code, row.payload.uom]))) {
        addIssue({
          code: 'DUPLICATE_SOURCE', severity: 'WARNING', decisionStatus: 'PROPOSED', rowNumbers: duplicate.rows.map((row) => row.rowNumber),
          businessKey: 'material_code+uom', businessKeyValue: duplicate.key,
          component: duplicate.rows[0]?.component,
          message: 'Kandidat business key hitung COUNT berulang pada batch UJI; temuan tidak memblokir batch.',
          reason: 'Grain item_code/material_code dan kunci baris sumber masih perlu dikonfirmasi.',
        });
      }
    }

    const orderedIssues = orderIssues(issues);
    const errorCount = orderedIssues.filter((issue) => issue.severity === 'ERROR').length;
    const warningCount = orderedIssues.filter((issue) => issue.severity === 'WARNING').length;
    const cutoffId = typeof input.metadata.cutoff_id === 'string' ? input.metadata.cutoff_id : null;
    const batchContext = {
      batchId: input.batchId,
      kind: input.kind,
      warehouseId: input.warehouseId,
      mode: input.mode,
      cutoffId,
      contractVersion: input.contractVersion,
      sourceHash: input.sourceHash,
      referenceSnapshotVersion: referenceSnapshot.version,
    };
    const fingerprint = computeValidationFingerprint({
      batchId: input.batchId,
      kind: input.kind,
      warehouseId: input.warehouseId,
      mode: input.mode,
      cutoffId,
      contractVersion: input.contractVersion,
      sourceHash: input.sourceHash,
      validationVersion: input.validationVersion,
      metadata: input.metadata,
      rows: input.rows,
      referenceSnapshot,
    });

    return {
      status: errorCount === 0 ? 'VALID' : 'INVALID',
      statusContractStatus: 'PROPOSED',
      errorCount,
      warningCount,
      rowCount: input.rows.length,
      issues: orderedIssues,
      validationVersion: input.validationVersion,
      issueIdentityStatus: 'PROPOSED',
      fingerprint,
      fingerprintStatus: 'PROPOSED',
      batchContext,
    };
  }

  return { validate };
}
