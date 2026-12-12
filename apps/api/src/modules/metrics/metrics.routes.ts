import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { BadRequestError, ForbiddenError } from '../../errors/app-error.js';
import { isUseCaseRoleAllowed } from '../../auth/auth.middleware.js';
import {
  calculateSupplierMetrics,
  toSupplierMetricsDtoCandidate,
  type SupplierMetricSource,
} from '../../features/supplier-metrics/index.js';
import { computeIVar, type IVarRunInput } from '../inventory-metrics/i-var.js';
import { readInventoryMetricsFixture, readSupplierMetricsFixture } from './uji-fixture.js';
import { loadInventoryRunsFromDb, loadSupplierSourceFromDb, type InventorySourceResult, type SupplierSourceResult } from './domain-metrics-source.js';
import { getDbPool } from '../../shared/db/pool.js';

export interface MetricsRouterDependencies {
  authenticate: RequestHandler;
  loadSupplierSource?: (warehouseId: string) => Promise<SupplierSourceResult>;
  loadInventoryRuns?: (warehouseId: string) => Promise<InventorySourceResult>;
}

const warehouseQuery = z.object({ warehouse_id: z.string().uuid() }).strict();

function authorize(req: Request, ucId: string, warehouseId: string) {
  const session = req.authContext;
  if (!session) throw new ForbiddenError();
  if (!isUseCaseRoleAllowed(ucId, session.actor.role)) throw new ForbiddenError();
  if (!session.actor.warehouses.some((warehouse) => warehouse.id === warehouseId)) {
    throw new ForbiddenError('Gudang berada di luar assignment sesi.');
  }
}

/**
 * Route metrik UJI hanya-baca (UC-08 dan UC-14).
 *
 * Batas yang dijaga:
 * - Otorisasi server-side: role use case dan assignment gudang dari sesi tepercaya.
 * - Sumber data adalah fixture UJI sintetis yang sudah berversi; setiap respons
 *   menyatakan `data_status: 'UJI'` dan status kontraknya (CANDIDATE/PROPOSED).
 * - Perhitungan dilakukan server-side oleh engine murni yang sudah diuji; route
 *   tidak mengarang angka dan tidak menulis ke basis data.
 * - Nilai yang bergantung pada keputusan yang belum final tetap ditandai melalui
 *   `open_decisions`/`decision_status`; tidak dipromosikan menjadi ACTUAL.
 */
export function createMetricsRouter(dependencies: MetricsRouterDependencies) {
  const router = Router();

  router.get('/inbound/metrics', dependencies.authenticate, async (req, res, next) => {
    try {
      const parsed = warehouseQuery.safeParse(req.query);
      if (!parsed.success) throw new BadRequestError('Filter metrik supplier tidak valid.', 'INVALID_METRICS_QUERY');
      authorize(req, 'UC-08', parsed.data.warehouse_id);

      const loaded = dependencies.loadSupplierSource
        ? await dependencies.loadSupplierSource(parsed.data.warehouse_id)
        : await loadSupplierSourceFromDb(getDbPool(), parsed.data.warehouse_id);
      const source: SupplierMetricSource = loaded.source;
      const result = calculateSupplierMetrics(source, loaded.fixture_version);
      const dto = toSupplierMetricsDtoCandidate(result, {
        generated_at: new Date().toISOString(),
        oracle_version: loaded.oracle_version,
        filter: { warehouse_id: parsed.data.warehouse_id, mode: 'UJI' },
      });

      res.json({
        data: {
          ...dto,
          source_status: loaded.source_status,
        },
        meta: { correlation_id: req.correlationId },
      });
    } catch (error) { next(error); }
  });

  router.get('/inventory/metrics', dependencies.authenticate, async (req, res, next) => {
    try {
      const parsed = warehouseQuery.safeParse(req.query);
      if (!parsed.success) throw new BadRequestError('Filter metrik persediaan tidak valid.', 'INVALID_METRICS_QUERY');
      authorize(req, 'UC-14', parsed.data.warehouse_id);

      const loaded = dependencies.loadInventoryRuns
        ? await dependencies.loadInventoryRuns(parsed.data.warehouse_id)
        : await loadInventoryRunsFromDb(getDbPool(), parsed.data.warehouse_id);
      const result = computeIVar(loaded.runs as IVarRunInput[]);

      res.json({
        data: {
          ...result,
          data_status: 'UJI',
          contract_status: 'PROPOSED',
          source_status: loaded.source_status,
          warehouse_id: parsed.data.warehouse_id,
          open_decisions: [
            'D-06/OD-05: pemilihan latest run, eligibility lintas run, I-EXACT, I-COVER, dan I-REPEAT belum ditutup.',
            'Setiap run ditampilkan terpisah apa adanya; nilai nonvalid tidak pernah ditampilkan sebagai 0.',
          ],
        },
        meta: { correlation_id: req.correlationId },
      });
    } catch (error) { next(error); }
  });

  return router;
}
