import type { Pool } from 'pg';
import type {
  CommitmentEvent,
  InboundRecord,
  ReceivingEvent,
  SupplierMetricSource,
} from '../../features/supplier-metrics/index.js';
import type { IVarLineInput, IVarRunInput } from '../inventory-metrics/i-var.js';

export interface SupplierSourceResult {
  source: SupplierMetricSource;
  fixture_version: string;
  oracle_version: string;
  source_status: 'DB_DOMAIN';
}

export interface InventorySourceResult {
  runs: IVarRunInput[];
  source_status: 'DB_DOMAIN';
}

/** Membaca referensi inbound, janji, dan penerimaan dari tabel domain UJI. */
export async function loadSupplierSourceFromDb(pool: Pool, warehouseId: string): Promise<SupplierSourceResult> {
  const inbound = await pool.query<InboundRecord & { final_at: Date | null }>(
    `SELECT ir.source_ref AS inbound_ref, ir.warehouse_id::text, ir.mode,
            s.code AS supplier_code, m.code AS material_code, ir.uom,
            to_char(ir.requested_date,'YYYY-MM-DD') AS requested_date,
            ir.expected_quantity::text AS expected_quantity,
            CASE WHEN closing.id IS NULL THEN 'OPEN' ELSE 'FINAL' END AS status,
            to_char(closing.received_at AT TIME ZONE 'Asia/Jakarta','YYYY-MM-DD') AS final_arrival_date,
            closing.received_at AS final_at,
            ir.source_ref AS source_reference
     FROM inbound_references ir
     JOIN suppliers s ON s.id=ir.supplier_id
     JOIN materials m ON m.id=ir.material_id
     LEFT JOIN LATERAL (
       SELECT re.id, re.received_at FROM receiving_events re
       WHERE re.inbound_id=ir.id AND re.is_closing
       ORDER BY re.received_at DESC LIMIT 1
     ) closing ON TRUE
     WHERE ir.warehouse_id=$1 AND ir.mode='UJI'
     ORDER BY ir.requested_date, ir.source_ref`,
    [warehouseId],
  );
  const commitments = await pool.query<CommitmentEvent & { event_at: Date }>(
    `SELECT ir.source_ref AS inbound_ref, ce.event_ref, ce.event_type,
            to_char(ce.promised_date,'YYYY-MM-DD') AS promised_date,
            ce.event_at, ir.source_ref AS source_reference
     FROM commitment_events ce JOIN inbound_references ir ON ir.id=ce.inbound_id
     WHERE ir.warehouse_id=$1 AND ir.mode='UJI'
     ORDER BY ce.event_at, ce.event_ref`,
    [warehouseId],
  );
  const receipts = await pool.query<ReceivingEvent & { received_at: Date }>(
    `SELECT ir.source_ref AS inbound_ref, re.event_ref, re.received_quantity::text,
            re.uom, re.received_at, re.is_closing, re.closing_reference,
            ir.source_ref AS source_reference
     FROM receiving_events re JOIN inbound_references ir ON ir.id=re.inbound_id
     WHERE ir.warehouse_id=$1 AND ir.mode='UJI'
     ORDER BY re.received_at, re.event_ref`,
    [warehouseId],
  );
  return {
    source: {
      data_status: 'UJI',
      inbound: inbound.rows.map((row) => ({
        ...row,
        release_date: null,
        final_completion_at: row.final_at ? row.final_at.toISOString() : null,
      })),
      commitments: commitments.rows.map((row) => ({
        ...row,
        event_at: row.event_at.toISOString(),
      })),
      receipts: receipts.rows.map((row) => ({
        ...row,
        received_at: row.received_at.toISOString(),
      })),
    },
    fixture_version: 'domain-postgres-0.1',
    oracle_version: 'uji-engine/proposed-0.1',
    source_status: 'DB_DOMAIN',
  };
}

/** Membaca run rekonsiliasi tersimpan dan lines-nya dari tabel domain UJI. */
export async function loadInventoryRunsFromDb(pool: Pool, warehouseId: string): Promise<InventorySourceResult> {
  const runs = await pool.query<{
    run_id: string; cutoff_id: string; rule_version: string; commit_order: string;
  }>(
    `SELECT r.id::text AS run_id, s.cutoff_id::text, r.rule_version,
            (extract(epoch FROM r.created_at)*1000000)::bigint::text AS commit_order
     FROM reconciliation_runs r
     JOIN stock_snapshots s ON s.id=r.stock_snapshot_id
     JOIN import_batches b ON b.id=s.batch_id
     WHERE b.warehouse_id=$1 AND b.mode='UJI'
     ORDER BY r.created_at, r.id`,
    [warehouseId],
  );
  const result: IVarRunInput[] = [];
  for (const run of runs.rows) {
    const lines = await pool.query<IVarLineInput>(
      `SELECT m.code AS material_id, rl.status, rl.variance::text,
              sl.system_quantity::text, cl.physical_quantity::text
       FROM reconciliation_lines rl
       JOIN materials m ON m.id=rl.material_id
       LEFT JOIN stock_lines sl ON sl.id=rl.stock_line_id
       LEFT JOIN count_lines cl ON cl.id=rl.count_line_id
       WHERE rl.run_id=$1 ORDER BY m.code`,
      [run.run_id],
    );
    result.push({
      run_id: run.run_id,
      cutoff_id: run.cutoff_id,
      rule_version: run.rule_version,
      lines: lines.rows,
    });
  }
  return { runs: result, source_status: 'DB_DOMAIN' };
}
