import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { ImportKind, ReferenceSnapshot, ReferenceLookupContext, CutoffReference } from '../import-validation/types.js';

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** Loads only reference data that exists in migrations 001–004; no timestamp is used as a revision. */
export async function readUjiReferenceSnapshot(
  client: PoolClient,
  context: ReferenceLookupContext,
): Promise<ReferenceSnapshot> {
  if (context.mode !== 'UJI') throw new Error('REFERENCE_MODE_UNSUPPORTED');
  const materials = await client.query<{ code: string }>(
    'SELECT code FROM materials WHERE mode = $1 ORDER BY code', [context.mode],
  );
  const suppliers = await client.query<{ code: string }>(
    'SELECT code FROM suppliers WHERE mode = $1 ORDER BY code', [context.mode],
  );
  const cutoffs = await client.query<{ id: string; status: string }>(
    'SELECT id, status FROM cutoff_contexts WHERE warehouse_id = $1 AND mode = $2 ORDER BY id',
    [context.warehouseId, context.mode],
  );
  const expected = await client.query<{ source_ref: string; material_code: string; uom: string }>(
    `SELECT r.source_ref, m.code AS material_code, r.uom
     FROM inbound_references r
     JOIN materials m ON m.id = r.material_id
     WHERE r.warehouse_id = $1 AND r.mode = $2
     ORDER BY r.source_ref`,
    [context.warehouseId, context.mode],
  );
  const commitments = await client.query<{
    inbound_source_ref: string; event_ref: string; event_type: 'INITIAL' | 'CHANGE'; event_at: Date;
  }>(
    `SELECT r.source_ref AS inbound_source_ref, c.event_ref, c.event_type, c.event_at
     FROM commitment_events c
     JOIN inbound_references r ON r.id = c.inbound_id
     WHERE r.warehouse_id = $1 AND r.mode = $2
     ORDER BY r.source_ref, c.event_at, c.event_ref`,
    [context.warehouseId, context.mode],
  );

  // Materials/suppliers are mode-scoped global masters in migrations 001–004;
  // the schema has no warehouse column. Warehouse authorization is enforced
  // against the batch and trusted actor before this snapshot is loaded.
  const snapshotContent = {
    materials: materials.rows.map(({ code }) => ({ code, uom: '' })),
    suppliers: suppliers.rows.map(({ code }) => ({ code })),
    expected: expected.rows.map((row) => ({
      sourceRef: row.source_ref,
      committed: true,
      materialCode: row.material_code,
      uom: row.uom,
    })),
    commitments: commitments.rows.map((row) => ({
      inboundSourceRef: row.inbound_source_ref,
      eventRef: row.event_ref,
      eventType: row.event_type,
      eventAt: row.event_at.toISOString(),
      committed: true,
    })),
    cutoffs: cutoffs.rows.map(({ id, status }): { id: string; status: CutoffReference['status'] } => ({
      id,
      status: status === 'SIMULATED' || status === 'VERIFIED' ? status : 'UNVERIFIED',
    })),
  };
  const version = createHash('sha256').update(canonical(snapshotContent)).digest('hex');
  return {
    version,
    materials: snapshotContent.materials.map((item) => ({ ...item, mode: 'UJI', warehouseId: context.warehouseId })),
    suppliers: snapshotContent.suppliers.map((item) => ({ ...item, mode: 'UJI', warehouseId: context.warehouseId })),
    expected: snapshotContent.expected.map((item) => ({ ...item, mode: 'UJI', warehouseId: context.warehouseId })),
    commitments: snapshotContent.commitments.map((item) => ({ ...item, mode: 'UJI', warehouseId: context.warehouseId })),
    cutoffs: snapshotContent.cutoffs.map((item) => ({ ...item, mode: 'UJI', warehouseId: context.warehouseId })),
  };
}

export function referenceSnapshotHash(snapshot: ReferenceSnapshot): string {
  return createHash('sha256').update(canonical(snapshot)).digest('hex');
}

export function normalizedContractForAdapter(kind: ImportKind, sourceAdapterVersion: string): string | undefined {
  if (
    ['EXPECTED', 'COMMITMENT', 'RECEIVING', 'STOCK', 'COUNT'].includes(kind) &&
    (sourceAdapterVersion === 'uji-fixture/proposed-0.1' ||
      sourceAdapterVersion === 'uji-tabular/candidate-0.1')
  ) return 'proposed-0.1';
  return undefined;
}
