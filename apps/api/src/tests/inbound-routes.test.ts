import express, { type Application, type RequestHandler } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { UserRole } from '@siris/contracts';
import { correlationIdMiddleware } from '../middleware/correlation-id.js';
import { errorHandler } from '../middleware/error-handler.js';
import { createInboundRouter } from '../modules/inbound/inbound.routes.js';

const WAREHOUSE = '00000000-0000-4000-8000-000000000001';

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
  rows: Record<string, unknown>[] = [],
  warehouseIds: readonly string[] = [WAREHOUSE],
): Application {
  const app = express();
  app.use(correlationIdMiddleware);
  app.use('/api/v1', createInboundRouter({
    authenticate: authenticateAs(role, warehouseIds),
    getPool: () => ({ query: async () => ({ rows }) }) as never,
  }));
  app.use(errorHandler);
  return app;
}

describe('UC-07 GET /api/v1/inbound/history', () => {
  it('mengembalikan timeline commitment/receiving pada scope gudang UJI', async () => {
    const response = await request(buildApp('WAREHOUSE', [{
      inbound_id: '40000000-0000-4000-8000-000000000001',
      source_ref: 'UJI-IN-1',
      event_type: 'INITIAL',
      promised_date: '2026-12-12',
      occurred_at: '2026-12-12T08:00:00.000Z',
      source_row_id: '50000000-0000-4000-8000-000000000001',
      received_quantity: null,
      uom: null,
      is_closing: null,
    }]))
      .get('/api/v1/inbound/history')
      .query({ warehouse_id: WAREHOUSE, mode: 'UJI' });

    expect(response.status, JSON.stringify(response.body)).toBe(200);
    expect(response.body.data).toMatchObject({
      data_status: 'UJI',
      contract_status: 'PROPOSED',
      next_cursor: null,
    });
    expect(response.body.data.items[0]).toMatchObject({
      inbound_id: '40000000-0000-4000-8000-000000000001',
      event_type: 'INITIAL',
      mode: 'UJI',
    });
  });

  it('menolak mode ACTUAL, role tidak berhak, dan cursor rusak', async () => {
    const actual = await request(buildApp('WAREHOUSE'))
      .get('/api/v1/inbound/history')
      .query({ warehouse_id: WAREHOUSE, mode: 'ACTUAL' });
    expect(actual.status).toBe(422);
    expect(actual.body.error.code).toBe('MODE_NOT_ENABLED');

    const forbidden = await request(buildApp('PRODUCTION'))
      .get('/api/v1/inbound/history')
      .query({ warehouse_id: WAREHOUSE });
    expect(forbidden.status).toBe(403);

    const cursor = await request(buildApp('WAREHOUSE'))
      .get('/api/v1/inbound/history')
      .query({ warehouse_id: WAREHOUSE, cursor: 'bukan-cursor' });
    expect(cursor.status).toBe(400);
    expect(cursor.body.error.code).toBe('INVALID_CURSOR');
  });
});
