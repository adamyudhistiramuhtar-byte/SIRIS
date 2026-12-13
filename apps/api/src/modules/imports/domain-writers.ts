import type { PoolClient } from 'pg';
import { AppError, ConflictError } from '../../errors/app-error.js';
import type { DomainCommitContext, DomainCommitWriter } from './domain-commit.js';
import type { ImportKind } from './staging-contract.js';
import {
  PostgresImportStagingRepository,
  type StoredValidationRow,
} from './import-staging.repository.js';

function invalidMetadata(message: string): AppError {
  return new AppError(422, 'INVALID_METADATA', message);
}

function stateConflict(message: string): ConflictError {
  return new ConflictError(message, 'STATE_CONFLICT');
}

/**
 * Konflik duplikasi BR-IMP-04 (klarifikasi 13 Des 2026): tetap 409 `STATE_CONFLICT`, ditambah
 * penanda duplikasi dan id batch lama. Id hanya diisi bila batch lama dalam cakupan akses pemanggil.
 */
export class DuplicateImportConflictError extends ConflictError {
  readonly duplicate = true as const;
  readonly existingBatchId: string | null;

  constructor(message: string, existingBatchId: string | null) {
    super(message, 'STATE_CONFLICT');
    this.existingBatchId = existingBatchId;
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string }).code === '23505';
}

/**
 * Menjalankan INSERT di dalam SAVEPOINT supaya, bila terjadi unique violation, transaksi masih
 * dapat membaca baris lama untuk mengidentifikasi batch asalnya. Transaksi tetap dibatalkan oleh
 * pemanggil karena galat dilempar ulang.
 */
async function insertOrDuplicate(
  client: PoolClient,
  insert: () => Promise<unknown>,
  findExisting: () => Promise<string | null>,
  message: string,
): Promise<void> {
  await client.query('SAVEPOINT domain_writer_insert');
  try {
    await insert();
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    await client.query('ROLLBACK TO SAVEPOINT domain_writer_insert');
    throw new DuplicateImportConflictError(message, await findExisting());
  }
  await client.query('RELEASE SAVEPOINT domain_writer_insert');
}

/**
 * Cakupan akses mengikuti otorisasi batch di repo ini (`findOwnedBatch`): batch dibuat oleh aktor
 * yang sama, gudangnya termasuk penugasan aktor, dan jenisnya sama (use case dan role sama).
 * Batch yang sedang di-commit tidak dihitung sebagai batch lama. Parameter $1 dan $2 dipakai
 * kondisi kunci; $3 sampai $7 dipakai filter cakupan.
 */
async function existingBatchInScope(
  client: PoolClient,
  context: DomainCommitContext,
  fromAndWhere: string,
  keyValues: [unknown, unknown, unknown?],
): Promise<string | null> {
  const third = keyValues.length === 3 ? keyValues[2] : null;
  const result = await client.query<{ batch_id: string }>(
    `SELECT b.id::text AS batch_id
     ${fromAndWhere}
       AND b.id <> $4::uuid
       AND b.kind = $5
       AND b.created_by = $6::uuid
       AND b.warehouse_id = ANY($7::uuid[])
     ORDER BY b.created_at ASC
     LIMIT 1`,
    [keyValues[0], keyValues[1], third, context.batch.batch_id, context.batch.kind,
      context.actor.actor_id, context.actor.warehouse_ids],
  );
  return result.rows[0]?.batch_id ?? null;
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw invalidMetadata(`Field ${field} wajib berupa teks tidak kosong.`);
  }
  return value;
}

function requiredDecimal(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^-?(?:0|[1-9]\d{0,13})(?:\.\d{1,6})?$/.test(value)) {
    throw invalidMetadata(`Field ${field} wajib berupa desimal yang valid.`);
  }
  return value;
}

async function readRows(client: PoolClient, context: DomainCommitContext): Promise<StoredValidationRow[]> {
  return PostgresImportStagingRepository.readRows(client, context.batch.batch_id);
}

async function resolveMaterialId(client: PoolClient, code: string, mode: 'UJI'): Promise<string> {
  const result = await client.query<{ id: string }>(
    'SELECT id::text AS id FROM materials WHERE code = $1 AND mode = $2',
    [code, mode],
  );
  const material = result.rows[0];
  if (!material) throw invalidMetadata(`Material ${code} tidak ditemukan pada master UJI.`);
  return material.id;
}

async function resolveSupplierId(client: PoolClient, code: string, mode: 'UJI'): Promise<string> {
  const result = await client.query<{ id: string }>(
    'SELECT id::text AS id FROM suppliers WHERE code = $1 AND mode = $2',
    [code, mode],
  );
  const supplier = result.rows[0];
  if (!supplier) throw invalidMetadata(`Supplier ${code} tidak ditemukan pada master UJI.`);
  return supplier.id;
}

async function resolveInboundId(
  client: PoolClient,
  warehouseId: string,
  sourceRef: string,
): Promise<string> {
  const result = await client.query<{ id: string }>(
    'SELECT id::text AS id FROM inbound_references WHERE warehouse_id = $1 AND mode = $2 AND source_ref = $3',
    [warehouseId, 'UJI', sourceRef],
  );
  const inbound = result.rows[0];
  if (!inbound) {
    throw stateConflict(`Referensi inbound ${sourceRef} belum di-commit untuk gudang ini.`);
  }
  return inbound.id;
}

async function writeExpected(client: PoolClient, context: DomainCommitContext): Promise<void> {
  for (const row of await readRows(client, context)) {
    const normalized = row.normalized as Record<string, unknown>;
    const sourceRef = requiredString(normalized.source_ref, 'source_ref');
    const materialCode = requiredString(normalized.material_code, 'material_code');
    const supplierCode = requiredString(normalized.supplier_code, 'supplier_code');
    const uom = requiredString(normalized.uom, 'uom');
    const requestedDate = requiredString(normalized.requested_date, 'requested_date');
    const expectedQuantity = requiredDecimal(normalized.expected_quantity, 'expected_quantity');
    if (expectedQuantity.startsWith('-')) {
      throw stateConflict(`Kuantitas EXPECTED ${sourceRef} tidak boleh negatif.`);
    }
    const materialId = await resolveMaterialId(client, materialCode, 'UJI');
    const supplierId = await resolveSupplierId(client, supplierCode, 'UJI');
    await insertOrDuplicate(
      client,
      () => client.query(
        `INSERT INTO inbound_references
           (warehouse_id, mode, source_ref, material_id, supplier_id, uom,
            requested_date, expected_quantity, source_row_id)
         VALUES ($1, 'UJI', $2, $3, $4, $5, $6, $7, $8)`,
        [context.batch.warehouse_id, sourceRef, materialId, supplierId, uom,
          requestedDate, expectedQuantity, row.id],
      ),
      () => existingBatchInScope(
        client,
        context,
        `FROM inbound_references t
         JOIN staging_rows s ON s.id = t.source_row_id
         JOIN import_batches b ON b.id = s.batch_id
         WHERE t.warehouse_id = $1::uuid AND t.mode = 'UJI' AND t.source_ref = $2 AND $3::boolean IS NULL`,
        [context.batch.warehouse_id, sourceRef],
      ),
      `Referensi inbound ${sourceRef} duplikat dalam satu batch.`,
    );
  }
}

async function writeCommitment(client: PoolClient, context: DomainCommitContext): Promise<void> {
  const seenInitial = new Set<string>();
  for (const row of await readRows(client, context)) {
    const normalized = row.normalized as Record<string, unknown>;
    const inboundSourceRef = requiredString(normalized.inbound_source_ref, 'inbound_source_ref');
    const eventRef = requiredString(normalized.event_ref, 'event_ref');
    const eventType = requiredString(normalized.event_type, 'event_type');
    const promisedDate = requiredString(normalized.promised_date, 'promised_date');
    const eventAt = requiredString(normalized.event_at, 'event_at');
    if (eventType !== 'INITIAL' && eventType !== 'CHANGE') {
      throw invalidMetadata(`event_type ${eventType} tidak dikenal.`);
    }
    const inboundId = await resolveInboundId(client, context.batch.warehouse_id, inboundSourceRef);
    if (eventType === 'CHANGE' && !seenInitial.has(inboundId)) {
      const initial = await client.query(
        "SELECT 1 FROM commitment_events WHERE inbound_id = $1 AND event_type = 'INITIAL'",
        [inboundId],
      );
      if (!initial.rowCount) {
        throw stateConflict(`Event CHANGE ${eventRef} membutuhkan INITIAL untuk inbound yang sama.`);
      }
    }
    await insertOrDuplicate(
      client,
      () => client.query(
        `INSERT INTO commitment_events
           (inbound_id, event_ref, event_type, promised_date, event_at, source_row_id)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [inboundId, eventRef, eventType, promisedDate, eventAt, row.id],
      ),
      () => existingBatchInScope(
        client,
        context,
        `FROM commitment_events t
         JOIN staging_rows s ON s.id = t.source_row_id
         JOIN import_batches b ON b.id = s.batch_id
         WHERE t.inbound_id = $1::uuid AND (t.event_ref = $2 OR ($3::boolean AND t.event_type = 'INITIAL'))`,
        [inboundId, eventRef, eventType === 'INITIAL'],
      ),
      `Event komitmen ${eventRef} duplikat atau INITIAL ganda.`,
    );
    if (eventType === 'INITIAL') seenInitial.add(inboundId);
  }
}

async function writeReceiving(client: PoolClient, context: DomainCommitContext): Promise<void> {
  const closedInBatch = new Set<string>();
  for (const row of await readRows(client, context)) {
    const normalized = row.normalized as Record<string, unknown>;
    const inboundSourceRef = requiredString(normalized.inbound_source_ref, 'inbound_source_ref');
    const eventRef = requiredString(normalized.event_ref, 'event_ref');
    const receivedQuantity = requiredDecimal(normalized.received_quantity, 'received_quantity');
    const uom = requiredString(normalized.uom, 'uom');
    const receivedAt = requiredString(normalized.received_at, 'received_at');
    const isClosing = normalized.is_closing;
    const closingReference = normalized.closing_reference;
    if (typeof isClosing !== 'boolean') throw invalidMetadata('Field is_closing wajib boolean.');
    if (isClosing && (typeof closingReference !== 'string' || closingReference.trim() === '')) {
      throw invalidMetadata('closing_reference wajib diisi bila is_closing=true.');
    }
    if (!isClosing && closingReference !== null && typeof closingReference !== 'string') {
      throw invalidMetadata('closing_reference harus null atau teks.');
    }
    if (receivedQuantity.startsWith('-')) {
      throw stateConflict(`Kuantitas RECEIVING ${eventRef} tidak boleh negatif.`);
    }
    const inboundId = await resolveInboundId(client, context.batch.warehouse_id, inboundSourceRef);
    if (closedInBatch.has(inboundId)) {
      throw stateConflict(`Inbound ${inboundSourceRef} sudah ditutup dalam batch ini.`);
    }
    const closing = await client.query('SELECT 1 FROM receiving_events WHERE inbound_id = $1 AND is_closing', [inboundId]);
    if (closing.rowCount) {
      throw stateConflict(`Inbound ${inboundSourceRef} sudah ditutup; koreksi belum diizinkan (OD-06).`);
    }
    await insertOrDuplicate(
      client,
      () => client.query(
        `INSERT INTO receiving_events
           (inbound_id, event_ref, received_quantity, uom, received_at, is_closing,
            closing_reference, source_row_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [inboundId, eventRef, receivedQuantity, uom, receivedAt, isClosing,
          isClosing ? closingReference : null, row.id],
      ),
      () => existingBatchInScope(
        client,
        context,
        `FROM receiving_events t
         JOIN staging_rows s ON s.id = t.source_row_id
         JOIN import_batches b ON b.id = s.batch_id
         WHERE t.inbound_id = $1::uuid AND (t.event_ref = $2 OR ($3::boolean AND t.is_closing))`,
        [inboundId, eventRef, isClosing],
      ),
      `Event penerimaan ${eventRef} duplikat atau closing ganda.`,
    );
    if (isClosing) closedInBatch.add(inboundId);
  }
}

async function writeStock(client: PoolClient, context: DomainCommitContext): Promise<void> {
  const cutoffId = context.batch.cutoff_id;
  if (!cutoffId) throw stateConflict('Batch STOCK tidak memiliki cutoff UJI.');
  const snapshot = await client.query<{ id: string }>(
    'INSERT INTO stock_snapshots (batch_id, cutoff_id) VALUES ($1, $2) RETURNING id::text AS id',
    [context.batch.batch_id, cutoffId],
  );
  const snapshotId = snapshot.rows[0]?.id;
  if (!snapshotId) throw invalidMetadata('Snapshot stok gagal dibuat.');
  const seen = new Set<string>();
  for (const row of await readRows(client, context)) {
    const normalized = row.normalized as Record<string, unknown>;
    const materialCode = requiredString(normalized.material_code, 'material_code');
    const uom = requiredString(normalized.uom, 'uom');
    const systemQuantity = requiredDecimal(normalized.system_quantity, 'system_quantity');
    const materialId = await resolveMaterialId(client, materialCode, 'UJI');
    const key = `${materialId}|${uom}`;
    if (seen.has(key)) throw stateConflict(`Baris stok ${materialCode}/${uom} duplikat.`);
    seen.add(key);
    await client.query(
      `INSERT INTO stock_lines (snapshot_id, material_id, uom, system_quantity, source_row_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [snapshotId, materialId, uom, systemQuantity, row.id],
    );
    const storedRaw = (row.raw && typeof row.raw === 'object' ? row.raw : {}) as Record<string, unknown>;
    const raw = (storedRaw.raw && typeof storedRaw.raw === 'object' ? storedRaw.raw : storedRaw) as Record<string, unknown>;
    const ignored = new Set(['row_number', 'component', 'normalized', 'QTY AKHIR']);
    for (const [component, value] of Object.entries(raw)) {
      if (ignored.has(component) || value === null || value === undefined) continue;
      // Nama komponen support kosong atau lebih dari 64 karakter menggagalkan seluruh paket,
      // bukan dilewati diam-diam (SRS-59). Validator bisnis hanya melihat field normalized,
      // jadi pemeriksaan ini dilakukan di writer sebelum INSERT.
      if (component.length === 0 || component.length > 64) {
        throw invalidMetadata(`Nama komponen support STOCK pada baris ${materialCode}/${uom} kosong atau melebihi 64 karakter.`);
      }
      await client.query(
        `INSERT INTO stock_support_rows (snapshot_id, component, payload, source_row_id)
         VALUES ($1, $2, $3::jsonb, $4)`,
        [snapshotId, component, JSON.stringify({ value }), row.id],
      );
    }
  }
}

async function writeCount(client: PoolClient, context: DomainCommitContext): Promise<void> {
  const cutoffId = context.batch.cutoff_id;
  if (!cutoffId) throw stateConflict('Batch COUNT tidak memiliki cutoff UJI.');
  const session = await client.query<{ id: string }>(
    'INSERT INTO count_sessions (batch_id, cutoff_id) VALUES ($1, $2) RETURNING id::text AS id',
    [context.batch.batch_id, cutoffId],
  );
  const sessionId = session.rows[0]?.id;
  if (!sessionId) throw invalidMetadata('Sesi hitung gagal dibuat.');
  const seen = new Set<string>();
  for (const row of await readRows(client, context)) {
    const normalized = row.normalized as Record<string, unknown>;
    const materialCode = requiredString(normalized.material_code, 'material_code');
    const uom = requiredString(normalized.uom, 'uom');
    const isCounted = normalized.is_counted;
    const physicalQuantity = normalized.physical_quantity;
    if (typeof isCounted !== 'boolean') throw invalidMetadata('Field is_counted wajib boolean.');
    if (isCounted) {
      requiredDecimal(physicalQuantity, 'physical_quantity');
      if (typeof physicalQuantity === 'string' && physicalQuantity.startsWith('-')) {
        throw stateConflict(`Kuantitas fisik ${materialCode}/${uom} tidak boleh negatif.`);
      }
    } else if (physicalQuantity !== null) {
      throw invalidMetadata('physical_quantity wajib null bila is_counted=false.');
    }
    const materialId = await resolveMaterialId(client, materialCode, 'UJI');
    const key = `${materialId}|${uom}`;
    if (seen.has(key)) throw stateConflict(`Baris hitung ${materialCode}/${uom} duplikat.`);
    seen.add(key);
    await client.query(
      `INSERT INTO count_lines (session_id, material_id, uom, is_counted, physical_quantity, source_row_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [sessionId, materialId, uom, isCounted, isCounted ? physicalQuantity : null, row.id],
    );
  }
}

export const UJI_DOMAIN_COMMIT_WRITERS: Readonly<Record<ImportKind, DomainCommitWriter>> = {
  EXPECTED: { kind: 'EXPECTED', source: '012_uji_domain_commit_tables.sql:inbound_references', write: writeExpected },
  COMMITMENT: { kind: 'COMMITMENT', source: '012_uji_domain_commit_tables.sql:commitment_events', write: writeCommitment },
  RECEIVING: { kind: 'RECEIVING', source: '012_uji_domain_commit_tables.sql:receiving_events', write: writeReceiving },
  STOCK: { kind: 'STOCK', source: '012_uji_domain_commit_tables.sql:stock_snapshots', write: writeStock },
  COUNT: { kind: 'COUNT', source: '012_uji_domain_commit_tables.sql:count_sessions', write: writeCount },
};
