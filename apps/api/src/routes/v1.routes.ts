import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { authCsrfMiddleware, authMiddleware, authRouter } from '../auth/auth.routes.js';
import { importsRouter } from '../modules/imports/imports.routes.js';
import { auditRouter } from '../modules/audit/audit.routes.js';
import { createMetricsRouter } from '../modules/metrics/metrics.routes.js';
import { createReconciliationRouter } from '../modules/reconciliation/reconciliation.routes.js';
import { createInboundRouter } from '../modules/inbound/inbound.routes.js';
import { createInboundNotificationRouter } from '../modules/notification/inbound-notification.routes.js';
import { createWorkOrderRouter } from '../modules/work-order/work-order.routes.js';
import { createInventoryRouter } from '../modules/inventory/inventory.routes.js';
import { getDbPool } from '../shared/db/pool.js';
import { createEvidenceRouter } from '../modules/evidence/evidence.routes.js';
import { createInboundExceptionRouter } from '../modules/exception/inbound-exception.routes.js';
import { PrivateEvidenceStorage } from '../modules/evidence/private-evidence-storage.js';
import { env } from '../config/env.js';
import { isAbsolute, resolve } from 'node:path';

async function resolveUjiMaterialIds(codes: readonly string[]): Promise<Map<string, string>> {
  if (codes.length === 0) return new Map();
  const result = await getDbPool().query<{ code: string; id: string }>(
    "SELECT code, id::text AS id FROM materials WHERE mode = 'UJI' AND code = ANY($1::text[])",
    [codes],
  );
  return new Map(result.rows.map((row) => [row.code, row.id]));
}

export const v1Router = Router();

// Mount health routes under v1
v1Router.use(healthRouter);
v1Router.use(authRouter);
v1Router.use(importsRouter);
v1Router.use(auditRouter);
v1Router.use(createMetricsRouter({ authenticate: authMiddleware() }));
v1Router.use(createInboundRouter({ getPool: getDbPool, authenticate: authMiddleware() }));
  v1Router.use(createInboundNotificationRouter({ getPool: getDbPool, authenticate: authMiddleware() }));
  v1Router.use(createWorkOrderRouter({ getPool: getDbPool, authenticate: authMiddleware() }));
v1Router.use(createInboundExceptionRouter({ getPool: getDbPool, authenticate: authMiddleware() }));
v1Router.use(createInventoryRouter({ getPool: getDbPool, authenticate: authMiddleware() }));
v1Router.use(createEvidenceRouter({
  getPool: getDbPool,
  storage: env.PRIVATE_STORAGE_ROOT
    ? new PrivateEvidenceStorage(
        isAbsolute(env.PRIVATE_STORAGE_ROOT)
          ? env.PRIVATE_STORAGE_ROOT
          : resolve(process.cwd(), env.PRIVATE_STORAGE_ROOT),
        () => undefined,
      )
    : null,
  authenticate: authMiddleware(),
  csrf: authCsrfMiddleware(),
}));
v1Router.use(createReconciliationRouter({
  authenticate: authMiddleware(),
  csrf: authCsrfMiddleware(),
  resolveMaterialIds: resolveUjiMaterialIds,
  getPool: getDbPool,
}));
