import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createReconciliationRouter } from '../../apps/api/src/modules/reconciliation/reconciliation.routes.js';
import { correlationIdMiddleware } from '../../apps/api/src/middleware/correlation-id.js';
import { errorHandler } from '../../apps/api/src/middleware/error-handler.js';
import { closeDbPool, getDbPool } from '../../apps/api/src/shared/db/pool.js';

const enabled = process.env.SIRIS_RUN_PG_IMPORT_TESTS === 'true';

describe.skipIf(!enabled)('UC-12 GET /inventory/reconciliation dari tabel domain PostgreSQL', () => {
  it('membaca stock_lines dan count_lines yang tersimpan, bukan fixture UJI', async () => {
    const pool = getDbPool();
    const tag = randomUUID().slice(0, 8);
    const actor = await pool.query<{ id: string }>("SELECT id::text AS id FROM users WHERE username=$1", [process.env.SIRIS_UJI_WAREHOUSE_USERNAME]);
    const warehouse = await pool.query<{ id: string }>(
      `INSERT INTO warehouses(code, name, description, is_active)
       VALUES ($1, $2, $3, TRUE) RETURNING id::text AS id`,
      [`WHD-${tag}`, `Gudang domain ${tag}`, 'Isolasi uji GET reconciliation domain'],
    );
    const warehouseId = warehouse.rows[0].id;
    const cutoff = await pool.query<{ id: string }>(
      `INSERT INTO cutoff_contexts(id, warehouse_id, cutoff_date, cutoff_time, mode, status)
       VALUES ($1, $2, '2026-12-12', '23:59:00', 'UJI', 'SIMULATED') RETURNING id::text AS id`,
      [randomUUID(), warehouseId],
    );
    const cutoffId = cutoff.rows[0].id;
    const material = await pool.query<{ id: string }>("SELECT id::text AS id FROM materials WHERE mode='UJI' ORDER BY code LIMIT 1");
    const materialId = material.rows[0].id;
    const stockBatch = await pool.query<{ id: string }>(
      `INSERT INTO import_batches
         (warehouse_id, kind, mode, status, file_name, file_size_bytes, row_count, created_by, cutoff_id)
       VALUES ($1, 'STOCK', 'UJI', 'COMMITTED', 'uji-stock.csv', 16, 1, $2, $3)
       RETURNING id::text AS id`,
      [warehouseId, actor.rows[0].id, cutoffId],
    );
    const countBatch = await pool.query<{ id: string }>(
      `INSERT INTO import_batches
         (warehouse_id, kind, mode, status, file_name, file_size_bytes, row_count, created_by, cutoff_id)
       VALUES ($1, 'COUNT', 'UJI', 'COMMITTED', 'uji-count.csv', 16, 1, $2, $3)
       RETURNING id::text AS id`,
      [warehouseId, actor.rows[0].id, cutoffId],
    );
    const snapshot = await pool.query<{ id: string }>(
      `INSERT INTO stock_snapshots(batch_id, cutoff_id) VALUES ($1, $2) RETURNING id::text AS id`,
      [stockBatch.rows[0].id, cutoffId],
    );
    const session = await pool.query<{ id: string }>(
      `INSERT INTO count_sessions(batch_id, cutoff_id) VALUES ($1, $2) RETURNING id::text AS id`,
      [countBatch.rows[0].id, cutoffId],
    );
    const staging = await pool.query<{ id: string }>(
      `INSERT INTO staging_rows(batch_id, row_number, raw_payload, validation_status)
       VALUES ($1, 1, '{}'::jsonb, 'VALID') RETURNING id::text AS id`,
      [stockBatch.rows[0].id],
    );
    await pool.query(
      `INSERT INTO stock_lines(snapshot_id, material_id, uom, system_quantity, source_row_id)
       VALUES ($1, $2, 'KG', '10.000000', $3)`,
      [snapshot.rows[0].id, materialId, staging.rows[0].id],
    );
    await pool.query(
      `INSERT INTO count_lines(session_id, material_id, uom, is_counted, physical_quantity, source_row_id)
       VALUES ($1, $2, 'KG', TRUE, '4.000000', $3)`,
      [session.rows[0].id, materialId, staging.rows[0].id],
    );

    const app = express();
    app.use(correlationIdMiddleware);
    app.use(express.json());
    app.use('/api/v1', createReconciliationRouter({
      authenticate: (req, _res, next) => {
        req.authContext = {
          sessionId: 'pg-test', csrfHash: 'pg-test', expiresAt: new Date(Date.now() + 3_600_000),
          actor: {
            accountId: actor.rows[0].id, username: 'uji_warehouse', displayName: 'UJI',
            role: 'WAREHOUSE', warehouses: [{ id: warehouseId, code: 'WHD', name: 'WHD' }],
          },
        };
        next();
      },
      csrf: (_req, _res, next) => next(),
      resolveMaterialIds: async () => new Map(),
      getPool: getDbPool,
    }));
    app.use(errorHandler);

    const response = await request(app).get('/api/v1/inventory/reconciliation')
      .query({ warehouse_id: warehouseId });

    expect(response.status, JSON.stringify(response.body)).toBe(200);
    expect(response.body.data).toMatchObject({
      ok: true, data_status: 'UJI', contract_status: 'CANDIDATE', source_status: 'UJI_DOMAIN',
      warehouse_id: warehouseId, cutoff_id: cutoffId,
    });
    expect(response.body.data.lines).toHaveLength(1);
    expect(response.body.data.lines[0]).toMatchObject({
      material_id: materialId, status: 'DISCREPANCY', variance: '-6.000000',
      stock_line_id: expect.any(String), count_line_id: expect.any(String),
    });
    await closeDbPool();
  }, 30_000);
});
