import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, ForbiddenError } from '../../errors/app-error.js';
import { isUseCaseRoleAllowed } from '../../auth/auth.middleware.js';
import { authMiddleware } from '../../auth/auth.routes.js';
import { getDbPool } from '../../shared/db/pool.js';
import { AUDIT_ACTIONS, AUDIT_OUTCOMES, AUDIT_REASON_CODES } from '../../audit/audit.repository.js';

const querySchema = z.object({
  warehouse_id: z.string().uuid(),
  batch_id: z.string().uuid().optional(),
  action: z.enum(AUDIT_ACTIONS).optional(),
  outcome: z.enum(AUDIT_OUTCOMES).optional(),
  reason_code: z.enum(AUDIT_REASON_CODES).optional(),
  correlation_id: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
}).strict();

export function createAuditRouter() {
  const router = Router();

  router.get('/audit/events', authMiddleware(), async (req, res, next) => {
    try {
      const parsed = querySchema.safeParse(req.query);
      if (!parsed.success) throw new BadRequestError('Filter audit UJI tidak valid.', 'INVALID_AUDIT_QUERY');
      const session = req.authContext;
      if (!session) throw new ForbiddenError();
      if (!isUseCaseRoleAllowed('UC-15', session.actor.role)) throw new ForbiddenError();
      if (!session.actor.warehouses.some((warehouse) => warehouse.id === parsed.data.warehouse_id)) {
        throw new ForbiddenError('Gudang berada di luar assignment sesi.');
      }

      const result = await getDbPool().query<{
        id: string; actor_id: string | null; warehouse_id: string | null; batch_id: string | null;
        mode: 'UJI' | null; action: string; outcome: string; correlation_id: string;
        reason_code: string | null;
        context_safe: Record<string, string | number | boolean | null>; created_at: Date;
      }>(
        `SELECT id, actor_id, warehouse_id, batch_id, mode, action, outcome, correlation_id,
                reason_code, context_safe, created_at
         FROM audit_events
         WHERE warehouse_id=$1 AND mode='UJI'
           AND ($2::uuid IS NULL OR batch_id=$2)
           AND ($3::text IS NULL OR action=$3)
           AND ($4::text IS NULL OR outcome=$4)
           AND ($5::text IS NULL OR reason_code=$5)
           AND ($6::uuid IS NULL OR correlation_id=$6)
         ORDER BY created_at DESC, id DESC
         LIMIT $7 OFFSET $8`,
        [parsed.data.warehouse_id, parsed.data.batch_id ?? null, parsed.data.action ?? null,
          parsed.data.outcome ?? null, parsed.data.reason_code ?? null,
          parsed.data.correlation_id ?? null, parsed.data.limit + 1, parsed.data.offset],
      );
      const hasMore = result.rows.length > parsed.data.limit;
      const rows = result.rows.slice(0, parsed.data.limit);
      res.json({
        data: {
          events: rows.map((event) => ({
            id: event.id,
            actor_id: event.actor_id,
            warehouse_id: event.warehouse_id,
            batch_id: event.batch_id,
            mode: event.mode,
            action: event.action,
            outcome: event.outcome,
            correlation_id: event.correlation_id,
            reason_code: event.reason_code,
            context_safe: event.context_safe,
            created_at: event.created_at.toISOString(),
          })),
          has_more: hasMore,
          next_offset: hasMore ? parsed.data.offset + parsed.data.limit : null,
        },
        meta: { correlation_id: req.correlationId },
      });
    } catch (error) { next(error); }
  });

  return router;
}

export const auditRouter = createAuditRouter();
