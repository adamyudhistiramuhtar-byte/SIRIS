import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { env } from '../../apps/api/src/config/env.js';
import { closeDbPool, getDbPool } from '../../apps/api/src/shared/db/pool.js';

const enabled = process.env.SIRIS_RUN_PG_IMPORT_TESTS === 'true';
const app = createApp();

describe.skipIf(!enabled)('SRS-49 audit lineage dari tabel domain (PostgreSQL)', () => {
  it('mengembalikan lineage batch beserta event audit yang sah pada scope gudang', async () => {
    const pool = getDbPool();
    const actor = await pool.query<{ id: string }>("SELECT id::text AS id FROM users WHERE username=$1", [process.env.SIRIS_UJI_WAREHOUSE_USERNAME]);
    const warehouse = await pool.query<{ id: string }>(
      `SELECT w.id::text AS id FROM warehouses w
       JOIN user_warehouses uw ON uw.warehouse_id=w.id
       WHERE uw.user_id=$1 ORDER BY w.created_at LIMIT 1`, [actor.rows[0].id],
    );
    const warehouseId = warehouse.rows[0].id;
    const batch = await pool.query<{ id: string }>(
      `INSERT INTO import_batches
         (warehouse_id, kind, mode, status, file_name, file_size_bytes, row_count, created_by,
          source_hash, source_adapter_version, contract_version, source_reference)
       VALUES ($1,'EXPECTED','UJI','STAGED','uji.csv',16,1,$2,$3,'uji-tabular/candidate-0.1','proposed-0.1','UJI-LINEAGE')
       RETURNING id::text AS id`,
      [warehouseId, actor.rows[0].id, 'a'.repeat(64)],
    );
    const correlationId = randomUUID();
    await pool.query(
      `INSERT INTO audit_events(actor_id,warehouse_id,mode,batch_id,action,outcome,correlation_id,context_safe)
       VALUES ($1,$2,'UJI',$3,'import.stage','SUCCESS',$4,'{"step":"staged"}'::jsonb)`,
      [actor.rows[0].id, warehouseId, batch.rows[0].id, correlationId],
    );
    const login = await request(app).post('/api/v1/auth/login').set('Origin', env.ALLOWED_ORIGIN)
      .send({ username: process.env.SIRIS_UJI_WAREHOUSE_USERNAME, password: process.env.SIRIS_UJI_WAREHOUSE_PASSWORD });
    expect(login.status, JSON.stringify(login.body)).toBe(200);
    const cookie = (login.headers['set-cookie'] as unknown as string[]).map((item) => item.split(';')[0]).join('; ');
    const response = await request(app).get('/api/v1/audit/lineage')
      .set('Cookie', cookie).query({ warehouse_id: warehouseId, batch_id: batch.rows[0].id });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    expect(response.body.data.batch).toMatchObject({
      batch_id: batch.rows[0].id, kind: 'EXPECTED', source_hash: 'a'.repeat(64),
      source_adapter_version: 'uji-tabular/candidate-0.1', contract_version: 'proposed-0.1',
    });
    expect(response.body.data.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: 'import.stage', outcome: 'SUCCESS', correlation_id: correlationId }),
    ]));
    const audit = await pool.query(
      "SELECT outcome FROM audit_events WHERE action='audit.lineage.read' AND batch_id=$1 ORDER BY created_at DESC LIMIT 1",
      [batch.rows[0].id],
    );
    expect(audit.rows[0]?.outcome).toBe('SUCCESS');
    await closeDbPool();
  }, 30_000);
});
