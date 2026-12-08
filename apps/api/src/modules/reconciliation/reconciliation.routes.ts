import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { AppError, BadRequestError, ForbiddenError } from '../../errors/app-error.js';
import { isUseCaseRoleAllowed } from '../../auth/auth.middleware.js';
import { reconcile } from './reconciliation-engine.js';
import { buildReconciliationPreviewInput } from './reconciliation-preview.js';
import { readCountFixture, readStockFixture } from '../metrics/uji-fixture.js';

export interface ReconciliationRouterDependencies {
  authenticate: RequestHandler;
  /** Resolusi kode material ke id master UJI. Kosong berarti kode tidak ditemukan. */
  resolveMaterialIds: (codes: readonly string[]) => Promise<Map<string, string>>;
}

const warehouseQuery = z.object({ warehouse_id: z.string().uuid() }).strict();

function authorize(req: Request, warehouseId: string) {
  const session = req.authContext;
  if (!session) throw new ForbiddenError();
  if (!isUseCaseRoleAllowed('UC-12', session.actor.role)) throw new ForbiddenError();
  if (!session.actor.warehouses.some((warehouse) => warehouse.id === warehouseId)) {
    throw new ForbiddenError('Gudang berada di luar assignment sesi.');
  }
}

/**
 * Pratinjau rekonsiliasi UJI hanya-baca (UC-12).
 *
 * Batas yang dijaga:
 * - Hanya membandingkan satu snapshot STOCK dengan satu sesi COUNT dari fixture
 *   UJI pada cutoff yang sama; tidak menyimpan run/line.
 * - `material_code` dipetakan ke id master UJI yang tersedia; kode tak dikenal
 *   menghasilkan 422 SOURCE_REQUIRED, bukan id karangan.
 * - Tidak memilih latest run, tidak menyimpan riwayat, dan tidak mengubah data.
 */
export function createReconciliationRouter(dependencies: ReconciliationRouterDependencies) {
  const router = Router();

  router.get('/inventory/reconciliation', dependencies.authenticate, async (req, res, next) => {
    try {
      const parsed = warehouseQuery.safeParse(req.query);
      if (!parsed.success) throw new BadRequestError('Filter rekonsiliasi tidak valid.', 'INVALID_RECONCILIATION_QUERY');
      authorize(req, parsed.data.warehouse_id);

      const stock = readStockFixture();
      const count = readCountFixture();
      const codes = [...new Set([
        ...stock.rows.map((row) => row.normalized.material_code),
        ...count.rows.map((row) => row.normalized.material_code),
      ])];
      const materialIds = await dependencies.resolveMaterialIds(codes);
      const built = buildReconciliationPreviewInput(
        stock,
        count,
        parsed.data.warehouse_id,
        (code) => materialIds.get(code) ?? null,
      );
      if (!built.ok) {
        throw new AppError(422, 'SOURCE_REQUIRED', 'Referensi material UJI belum tersedia untuk rekonsiliasi.', [
          {
            code: built.code,
            field: 'material_code',
            message: `Kode material ${built.material_code} tidak ada pada master UJI.`,
          },
        ]);
      }

      const result = reconcile(built.input);
      res.json({
        data: {
          ...result,
          data_status: 'UJI',
          contract_status: 'PROPOSED',
          source_status: 'UJI_FIXTURE',
          warehouse_id: parsed.data.warehouse_id,
          cutoff_id: stock.metadata.cutoff_id,
          open_decisions: [
            'D-05: fingerprint/reuse run dan penyimpanan reconciliation_lines belum diputuskan.',
            'D-06: pemilihan latest run dan riwayat (UC-13) belum diputuskan; tampilan ini hanya satu run on-demand.',
            'A.3/OD-05: alias UOM dan kebijakan saldo negatif belum diputuskan.',
          ],
        },
        meta: { correlation_id: req.correlationId },
      });
    } catch (error) { next(error); }
  });

  return router;
}
