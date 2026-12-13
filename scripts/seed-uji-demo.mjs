#!/usr/bin/env node
/**
 * Seed data UJI deterministik untuk demonstrasi SIRIS pada PostgreSQL lokal.
 * Hanya berjalan di luar production dengan SIRIS_UJI_SEED_ENABLED=true.
 */
import 'dotenv/config';
import pg from 'pg';

if (process.env.NODE_ENV === 'production' || process.env.SIRIS_UJI_SEED_ENABLED !== 'true') {
  throw new Error('Seed demo UJI hanya dapat dijalankan dengan SIRIS_UJI_SEED_ENABLED=true di luar production.');
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL wajib diisi.');

const WH_01 = '00000000-0000-0000-0000-000000000001';
const SUP_01 = '30000000-0000-4000-8000-000000000001';
const SUP_02 = '30000000-0000-4000-8000-000000000002';
const MAT_01 = '20000000-0000-4000-8000-000000000001';
const MAT_02 = '20000000-0000-4000-8000-000000000002';
const MAT_03 = '20000000-0000-4000-8000-000000000003';
const CUTOFF_01 = '40000000-0000-4000-8000-000000000001';

const BATCH_EXP = '50000000-0000-4000-8000-000000000001';
const BATCH_COM = '50000000-0000-4000-8000-000000000002';
const BATCH_REC = '50000000-0000-4000-8000-000000000003';
const BATCH_STK = '50000000-0000-4000-8000-000000000004';
const BATCH_CNT = '50000000-0000-4000-8000-000000000005';

const ROW_EXP_1 = '60000000-0000-4000-8000-000000000001';
const ROW_EXP_2 = '60000000-0000-4000-8000-000000000002';
const ROW_COM_1 = '60000000-0000-4000-8000-000000000003';
const ROW_COM_2 = '60000000-0000-4000-8000-000000000004';
const ROW_REC_1 = '60000000-0000-4000-8000-000000000005';
const ROW_STK_1 = '60000000-0000-4000-8000-000000000006';
const ROW_STK_2 = '60000000-0000-4000-8000-000000000007';
const ROW_CNT_1 = '60000000-0000-4000-8000-000000000008';
const ROW_CNT_2 = '60000000-0000-4000-8000-000000000009';

const INB_1 = '70000000-0000-4000-8000-000000000001';
const INB_2 = '70000000-0000-4000-8000-000000000002';
const SNAP_1 = '80000000-0000-4000-8000-000000000001';
const SESS_1 = '81000000-0000-4000-8000-000000000001';
const STK_LINE_1 = '82000000-0000-4000-8000-000000000001';
const STK_LINE_2 = '82000000-0000-4000-8000-000000000002';
const CNT_LINE_1 = '83000000-0000-4000-8000-000000000001';
const CNT_LINE_2 = '83000000-0000-4000-8000-000000000002';
const RUN_1 = '90000000-0000-4000-8000-000000000001';

const pool = new pg.Pool({ connectionString });
const client = await pool.connect();

try {
  await client.query('BEGIN');

  const userRes = await client.query("SELECT id::text, role FROM users WHERE role IN ('PURCHASING','WAREHOUSE')");
  const purchasingId = userRes.rows.find((r) => r.role === 'PURCHASING')?.id ?? null;
  const warehouseId = userRes.rows.find((r) => r.role === 'WAREHOUSE')?.id ?? purchasingId;
  if (!warehouseId) throw new Error('Jalankan npm run db:seed:uji-users terlebih dahulu.');

  // 1. Cutoff context UJI (SIMULATED)
  await client.query(
    `INSERT INTO cutoff_contexts(id, warehouse_id, cutoff_date, cutoff_time, mode, status, created_by)
     VALUES ($1, $2, '2026-12-13', '17:00:00', 'UJI', 'SIMULATED', $3)
     ON CONFLICT (id) DO NOTHING`,
    [CUTOFF_01, WH_01, warehouseId],
  );

  // 2. Import batches & staging rows
  const batches = [
    [BATCH_EXP, 'EXPECTED', 'uji-expected-demo.json', purchasingId, null],
    [BATCH_COM, 'COMMITMENT', 'uji-commitment-demo.json', purchasingId, null],
    [BATCH_REC, 'RECEIVING', 'uji-receiving-demo.json', warehouseId, null],
    [BATCH_STK, 'STOCK', 'uji-stock-demo.json', warehouseId, CUTOFF_01],
    [BATCH_CNT, 'COUNT', 'uji-count-demo.json', warehouseId, CUTOFF_01],
  ];
  for (const [id, kind, fileName, actor, cutoff] of batches) {
    await client.query(
      `INSERT INTO import_batches(id, warehouse_id, kind, mode, status, file_name, file_size_bytes, row_count, created_by, cutoff_id)
       VALUES ($1, $2, $3, 'UJI', 'COMMITTED', $4, 1024, 2, $5, $6)
       ON CONFLICT (id) DO NOTHING`,
      [id, WH_01, kind, fileName, actor, cutoff],
    );
  }

  const rows = [
    [ROW_EXP_1, BATCH_EXP, 1, { source_ref: 'UJI-PO-2026-001', material_code: 'UJI-MAT-01', expected_quantity: '100.000000' }],
    [ROW_EXP_2, BATCH_EXP, 2, { source_ref: 'UJI-PO-2026-002', material_code: 'UJI-MAT-02', expected_quantity: '50.000000' }],
    [ROW_COM_1, BATCH_COM, 1, { inbound_source_ref: 'UJI-PO-2026-001', event_ref: 'COM-UJI-001' }],
    [ROW_COM_2, BATCH_COM, 2, { inbound_source_ref: 'UJI-PO-2026-002', event_ref: 'COM-UJI-002' }],
    [ROW_REC_1, BATCH_REC, 1, { inbound_source_ref: 'UJI-PO-2026-001', event_ref: 'REC-UJI-001' }],
    [ROW_STK_1, BATCH_STK, 1, { material_code: 'UJI-MAT-01', system_quantity: '100.000000' }],
    [ROW_STK_2, BATCH_STK, 2, { material_code: 'UJI-MAT-02', system_quantity: '50.000000' }],
    [ROW_CNT_1, BATCH_CNT, 1, { material_code: 'UJI-MAT-01', physical_quantity: '100.000000' }],
    [ROW_CNT_2, BATCH_CNT, 2, { material_code: 'UJI-MAT-02', physical_quantity: '45.000000' }],
  ];
  for (const [id, batchId, rowNum, payload] of rows) {
    await client.query(
      `INSERT INTO staging_rows(id, batch_id, row_number, raw_payload, validation_status)
       VALUES ($1, $2, $3, $4::jsonb, 'VALID')
       ON CONFLICT (id) DO NOTHING`,
      [id, batchId, rowNum, JSON.stringify(payload)],
    );
  }

  // 3. Inbound references, commitment events, receiving events (delay + mismatch + open overdue)
  await client.query(
    `INSERT INTO inbound_references(id, warehouse_id, mode, source_ref, material_id, supplier_id, uom, requested_date, expected_quantity, source_row_id)
     VALUES
       ($1, $3, 'UJI', 'UJI-PO-2026-001', $4, $6, 'KG', '2026-12-05', 100.000000, $8),
       ($2, $3, 'UJI', 'UJI-PO-2026-002', $5, $7, 'KG', '2026-12-08', 50.000000, $9)
     ON CONFLICT (id) DO NOTHING`,
    [INB_1, INB_2, WH_01, MAT_01, MAT_02, SUP_01, SUP_02, ROW_EXP_1, ROW_EXP_2],
  );

  await client.query(
    `INSERT INTO commitment_events(inbound_id, event_ref, event_type, promised_date, event_at, source_row_id)
     VALUES
       ($1, 'COM-UJI-001', 'INITIAL', '2026-12-05', '2026-12-01T09:00:00+07:00', $3),
       ($2, 'COM-UJI-002', 'INITIAL', '2026-12-10', '2026-12-02T10:00:00+07:00', $4)
     ON CONFLICT (inbound_id, event_ref) DO NOTHING`,
    [INB_1, INB_2, ROW_COM_1, ROW_COM_2],
  );

  await client.query(
    `INSERT INTO receiving_events(inbound_id, event_ref, received_quantity, uom, received_at, is_closing, closing_reference, source_row_id)
     VALUES
       ($1, 'REC-UJI-001', 90.000000, 'KG', '2026-12-07T14:00:00+07:00', TRUE, 'GR-UJI-001', $2)
     ON CONFLICT (inbound_id, event_ref) DO NOTHING`,
    [INB_1, ROW_REC_1],
  );

  // 4. Work order materials (UC-06)
  await client.query(
    `INSERT INTO work_order_materials(warehouse_id, work_order_ref, material_id, required_quantity, uom, data_status)
     VALUES
       ($1, 'WO-UJI-2026-01', $2, 120.000000, 'KG', 'UJI'),
       ($1, 'WO-UJI-2026-02', $3, 60.000000, 'KG', 'UJI')
     ON CONFLICT (warehouse_id, work_order_ref, material_id, uom) DO NOTHING`,
    [WH_01, MAT_01, MAT_02],
  );

  // 5. Stock snapshot, count session & reconciliation run (UC-09, UC-10, UC-12, UC-13, UC-14)
  await client.query(
    `INSERT INTO stock_snapshots(id, batch_id, cutoff_id) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
    [SNAP_1, BATCH_STK, CUTOFF_01],
  );
  await client.query(
    `INSERT INTO stock_lines(id, snapshot_id, material_id, uom, system_quantity, source_row_id)
     VALUES
       ($1, $3, $4, 'KG', 100.000000, $6),
       ($2, $3, $5, 'KG', 50.000000, $7)
     ON CONFLICT (id) DO NOTHING`,
    [STK_LINE_1, STK_LINE_2, SNAP_1, MAT_01, MAT_02, ROW_STK_1, ROW_STK_2],
  );

  await client.query(
    `INSERT INTO count_sessions(id, batch_id, cutoff_id) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
    [SESS_1, BATCH_CNT, CUTOFF_01],
  );
  await client.query(
    `INSERT INTO count_lines(id, session_id, material_id, uom, is_counted, physical_quantity, source_row_id)
     VALUES
       ($1, $3, $4, 'KG', TRUE, 100.000000, $6),
       ($2, $3, $5, 'KG', TRUE, 45.000000, $7)
     ON CONFLICT (id) DO NOTHING`,
    [CNT_LINE_1, CNT_LINE_2, SESS_1, MAT_01, MAT_02, ROW_CNT_1, ROW_CNT_2],
  );

  await client.query(
    `INSERT INTO reconciliation_runs(id, stock_snapshot_id, count_session_id, created_by, rule_version)
     VALUES ($1, $2, $3, $4, 'siris-reconcile-v1')
     ON CONFLICT (id) DO NOTHING`,
    [RUN_1, SNAP_1, SESS_1, warehouseId],
  );
  await client.query(
    `INSERT INTO reconciliation_lines(run_id, material_id, stock_line_id, count_line_id, status, variance)
     VALUES
       ($1, $2, $4, $6, 'MATCHED', 0.000000),
       ($1, $3, $5, $7, 'DISCREPANCY', -5.000000)
     ON CONFLICT (run_id, material_id) DO NOTHING`,
    [RUN_1, MAT_01, MAT_02, STK_LINE_1, STK_LINE_2, CNT_LINE_1, CNT_LINE_2],
  );

  await client.query('COMMIT');
  console.log('Seed demo UJI berhasil (idempoten). Cutoff UUID:', CUTOFF_01);
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
