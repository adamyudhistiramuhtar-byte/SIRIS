import express, { type Application, type RequestHandler } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { UserRole } from '@siris/contracts';
import { correlationIdMiddleware } from '../middleware/correlation-id.js';
import { errorHandler } from '../middleware/error-handler.js';
import { createReconciliationRouter } from '../modules/reconciliation/reconciliation.routes.js';

const WAREHOUSE = '00000000-0000-4000-8000-000000000001';
const MATERIALS = new Map<string, string>([
  ['UJI-MAT-01', '20000000-0000-4000-8000-000000000001'],
  ['UJI-MAT-02', '20000000-0000-4000-8000-000000000002'],
  ['UJI-MAT-03', '20000000-0000-4000-8000-000000000003'],
]);

function authenticateAs(role: UserRole, warehouseIds: readonly string[]): RequestHandler {
  return (req, _res, next) => {
    req.authContext = {
      sessionId: 'test-session',
      csrfHash: 'test-csrf',
      expiresAt: new Date(Date.now() + 3_600_000),
      actor: {
        accountId: 'test-account',
        username: 'test-user',
        displayName: 'Test User',
        role,
        warehouses: warehouseIds.map((id) => ({ id, code: id, name: id })),
      },
    };
    next();
  };
}

function buildApp(
  role: UserRole,
  resolveMaterialIds: (codes: readonly string[]) => Promise<Map<string, string>> = async () => MATERIALS,
  warehouseIds: readonly string[] = [WAREHOUSE],
): Application {
  const app = express();
  app.use(correlationIdMiddleware);
  app.use(express.json());
  app.use('/api/v1', createReconciliationRouter({
    authenticate: authenticateAs(role, warehouseIds),
    csrf: (_req, _res, next) => next(),
    resolveMaterialIds,
    getPool: () => ({ connect: async () => { throw new Error('DB tidak dipakai pada tes ini'); } }) as never,
  }));
  app.use(errorHandler);
  return app;
}

describe('UC-12 GET /api/v1/inventory/reconciliation', () => {
  it('membandingkan snapshot STOCK dengan sesi COUNT dari fixture UJI', async () => {
    const response = await request(buildApp('WAREHOUSE'))
      .get('/api/v1/inventory/reconciliation')
      .query({ warehouse_id: WAREHOUSE });

    expect(response.status, JSON.stringify(response.body)).toBe(200);
    const data = response.body.data;
    expect(data).toMatchObject({
      ok: true,
      data_status: 'UJI',
      contract_status: 'PROPOSED',
      source_status: 'UJI_FIXTURE',
      rule_version: 'uji-engine/proposed-0.1',
    });
    expect(data.lines).toHaveLength(2);
    expect(data.lines[0]).toMatchObject({
      material_id: MATERIALS.get('UJI-MAT-01'),
      status: 'DISCREPANCY',
      variance: '-10.000000',
    });
    expect(data.lines[1]).toMatchObject({
      material_id: MATERIALS.get('UJI-MAT-02'),
      status: 'NOT_COUNTED',
      variance: null,
    });
  });

  it('menolak fail-closed ketika kode material tidak ada pada master UJI', async () => {
    const response = await request(buildApp('WAREHOUSE', async () => new Map()))
      .get('/api/v1/inventory/reconciliation')
      .query({ warehouse_id: WAREHOUSE });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('SOURCE_REQUIRED');
    expect(response.body.error.details[0].code).toBe('MISSING_REFERENCE');
  });

  it('menolak role yang tidak berhak atas UC-12', async () => {
    const response = await request(buildApp('PURCHASING'))
      .get('/api/v1/inventory/reconciliation')
      .query({ warehouse_id: WAREHOUSE });
    expect(response.status).toBe(403);
  });

  it('menolak gudang di luar assignment sesi', async () => {
    const response = await request(buildApp('WAREHOUSE', async () => MATERIALS, ['00000000-0000-4000-8000-0000000000ff']))
      .get('/api/v1/inventory/reconciliation')
      .query({ warehouse_id: WAREHOUSE });
    expect(response.status).toBe(403);
  });
});

describe('UC-12/UC-13 kontrak run rekonsiliasi tersimpan', () => {
  const snapshot = '00000000-0000-4000-8000-000000000011';
  const count = '00000000-0000-4000-8000-000000000012';

  it('mewajibkan Idempotency-Key dan body yang valid untuk membuat run', async () => {
    const app = buildApp('WAREHOUSE');
    const withoutKey = await request(app)
      .post('/api/v1/inventory/reconciliations')
      .send({ stock_snapshot_id: snapshot, count_session_id: count });
    expect(withoutKey.status).toBe(400);
    expect(withoutKey.body.error.code).toBe('INVALID_IDEMPOTENCY_KEY');

    const invalidBody = await request(app)
      .post('/api/v1/inventory/reconciliations')
      .set('Idempotency-Key', '11111111-1111-4111-8111-111111111111')
      .send({ stock_snapshot_id: 'bukan-uuid' });
    expect(invalidBody.status).toBe(400);
    expect(invalidBody.body.error.code).toBe('INVALID_RECONCILIATION_REQUEST');
  });

  it('menolak filter riwayat dan run id yang tidak valid', async () => {
    const app = buildApp('WAREHOUSE');
    const history = await request(app)
      .get('/api/v1/inventory/reconciliations')
      .query({ warehouse_id: 'bukan-uuid' });
    expect(history.status).toBe(400);

    const detail = await request(app).get('/api/v1/inventory/reconciliations/bukan-uuid');
    expect(detail.status).toBe(400);
    expect(detail.body.error.code).toBe('INVALID_RUN_ID');
  });
});
