import { Router, type Request, type RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { isUseCaseRoleAllowed } from '../../auth/auth.middleware.js';
import { BadRequestError, ForbiddenError, AppError } from '../../errors/app-error.js';

export interface InboundRouterDependencies {
  getPool: () => Pool;
  authenticate: RequestHandler;
}

interface HistoryItem {
  inbound_id: string;
  source_ref: string;
  event_ref: string | null;
  event_type: string;
  promised_date: string | null;
  occurred_at: string;
  source_row_id: string;
  received_quantity: string | null;
  uom: string | null;
  is_closing: boolean | null;
  material_code: string;
  supplier_code: string;
  reference_uom: string;
  requested_date: string;
  expected_quantity: string;
}

const historyQuery = z.object({
  warehouse_id: z.string().uuid(),
  mode: z.enum(['ACTUAL', 'UJI']).default('UJI'),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  cursor: z.string().min(1).max(256).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

function authorize(req: Request, warehouseId: string, mode: 'ACTUAL' | 'UJI'): void {
  const session = req.authContext;
  if (!session) throw new ForbiddenError();
  if (!isUseCaseRoleAllowed('UC-07', session.actor.role)) throw new ForbiddenError();
  if (!session.actor.warehouses.some((warehouse) => warehouse.id === warehouseId)) {
    throw new ForbiddenError('Gudang berada di luar assignment sesi.');
  }
  if (mode !== 'UJI') throw new AppError(422, 'MODE_NOT_ENABLED', 'Mode ACTUAL tidak diizinkan.');
}

function decodeCursor(cursor: string | undefined): { occurredAt: string; sourceRowId: string } | null {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      t?: unknown;
      id?: unknown;
    };
    if (typeof parsed.t !== 'string' || typeof parsed.id !== 'string') return null;
    if (!Number.isFinite(Date.parse(parsed.t))) return null;
    return { occurredAt: parsed.t, sourceRowId: parsed.id };
  } catch {
    return null;
  }
}

function encodeCursor(item: HistoryItem): string {
  return Buffer.from(JSON.stringify({ t: item.occurred_at, id: item.source_row_id }), 'utf8')
    .toString('base64url');
}

export function createInboundRouter(dependencies: InboundRouterDependencies) {
  const router = Router();

  router.get('/inbound/history', dependencies.authenticate, async (req, res, next) => {
    try {
      const parsed = historyQuery.safeParse(req.query);
      if (!parsed.success) throw new BadRequestError('Filter riwayat inbound tidak valid.', 'INVALID_INBOUND_HISTORY_QUERY');
      const { warehouse_id: warehouseId, mode, from, to, limit } = parsed.data;
      authorize(req, warehouseId, mode);
      const cursor = decodeCursor(parsed.data.cursor);
      if (parsed.data.cursor && !cursor) throw new BadRequestError('Cursor riwayat inbound tidak valid.', 'INVALID_CURSOR');

      const conditions: string[] = ['r.warehouse_id = $1', 'r.mode = $2'];
      const values: unknown[] = [warehouseId, mode];
      if (from) {
        values.push(from);
        conditions.push(`x.occurred_at >= $${values.length}::date`);
      }
      if (to) {
        values.push(to);
        conditions.push(`x.occurred_at < ($${values.length}::date + interval '1 day')`);
      }
      if (cursor) {
        values.push(cursor.occurredAt);
        const timeParam = values.length;
        values.push(cursor.sourceRowId);
        const idParam = values.length;
        conditions.push(`(x.occurred_at, x.source_row_id) < ($${timeParam}::timestamptz, $${idParam}::uuid)`);
      }
      values.push(limit + 1);
      const limitParam = values.length;

      const result = await dependencies.getPool().query<HistoryItem>(
        `SELECT x.inbound_id::text AS inbound_id, x.source_ref, x.event_ref, x.event_type,
                x.promised_date::text AS promised_date,
                x.occurred_at AS occurred_at, x.source_row_id::text AS source_row_id,
                x.received_quantity, x.uom, x.is_closing,
                m.code AS material_code, s.code AS supplier_code,
                r.uom AS reference_uom, r.requested_date::text AS requested_date,
                r.expected_quantity::text AS expected_quantity
         FROM (
           SELECT c.inbound_id, r.source_ref, c.event_ref, c.event_type, c.promised_date,
                  c.event_at AS occurred_at, c.source_row_id,
                  NULL::numeric AS received_quantity, NULL::text AS uom, NULL::boolean AS is_closing
           FROM commitment_events c
           JOIN inbound_references r ON r.id = c.inbound_id
           UNION ALL
           SELECT e.inbound_id, r.source_ref, NULL::text AS event_ref, 'RECEIVING' AS event_type, NULL::date AS promised_date,
                  e.received_at AS occurred_at, e.source_row_id,
                  e.received_quantity, e.uom, e.is_closing
           FROM receiving_events e
           JOIN inbound_references r ON r.id = e.inbound_id
           UNION ALL
           SELECT r.id AS inbound_id, r.source_ref, NULL::text AS event_ref, 'EXPECTED' AS event_type,
                  NULL::date AS promised_date, r.requested_date::timestamptz AS occurred_at,
                  r.source_row_id, NULL::numeric AS received_quantity, NULL::text AS uom,
                  NULL::boolean AS is_closing
           FROM inbound_references r
         ) x
         JOIN inbound_references r ON r.id = x.inbound_id
         JOIN materials m ON m.id = r.material_id
         JOIN suppliers s ON s.id = r.supplier_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY x.occurred_at DESC, x.source_row_id DESC
         LIMIT $${limitParam}`,
        values,
      );

      const rows = result.rows;
      const page = rows.slice(0, limit);
      const nextCursor = rows.length > limit && page.length > 0 ? encodeCursor(page[page.length - 1]) : null;
      res.json({
        data: {
          items: page.map((item) => ({
            ...item,
            occurred_at: new Date(item.occurred_at).toISOString(),
            mode,
          })),
          next_cursor: nextCursor,
          data_status: 'UJI',
          contract_status: 'PROPOSED',
        },
        meta: { correlation_id: req.correlationId },
      });
    } catch (error) { next(error); }
  });

  return router;
}
