import { createHash } from 'node:crypto';
import { Router, type Request, type RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { isUseCaseRoleAllowed } from '../../auth/auth.middleware.js';
import { appendAuditEvent } from '../../audit/audit.repository.js';
import { BadRequestError, ForbiddenError } from '../../errors/app-error.js';
import { evaluateInboundExceptions, type CommitmentEventInput, type InboundExceptionInput, type ReceivingEventInput } from '../exception/inbound-exception.js';

export interface InboundNotificationRouterDependencies {
  getPool: () => Pool;
  authenticate: RequestHandler;
}

const querySchema = z.object({
  warehouse_id: z.string().uuid(),
  mode: z.literal('UJI').default('UJI'),
  as_of: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strict();

export interface InboundNotification {
  notification_id: string;
  category: 'delivery_delay' | 'quantity_mismatch' | 'open_overdue';
  inbound_id: string;
  warehouse_id: string;
  severity: 'FINAL' | 'OPEN';
  message: string;
  source: 'inbound.exception.evaluation';
  data_status: 'CANDIDATE';
  as_of: string;
}

function todayJakarta(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date());
}

function authorize(req: Request, warehouseId: string): void {
  const session = req.authContext;
  if (!session) throw new ForbiddenError();
  if (!isUseCaseRoleAllowed('UC-05', session.actor.role)) throw new ForbiddenError();
  if (!session.actor.warehouses.some((warehouse) => warehouse.id === warehouseId)) {
    throw new ForbiddenError('Gudang berada di luar assignment sesi.');
  }
}

/** Turunan deterministik dari evaluasi exception yang sudah dihitung dari tabel domain. */
export function deriveInboundNotifications(
  inputs: readonly InboundExceptionInput[],
  warehouseId: string,
  asOf: string,
): InboundNotification[] {
  return evaluateInboundExceptions([...inputs]).flatMap((evaluation) => {
    const items: InboundNotification[] = [];
    for (const finalException of evaluation.final_exceptions) {
      const category = finalException.replace(/ /g, '_') as 'delivery_delay' | 'quantity_mismatch';
      const id = createHash('sha256')
        .update(JSON.stringify([category, evaluation.inbound_id, warehouseId, asOf, 'FINAL']))
        .digest('hex').slice(0, 24);
      items.push({
        notification_id: `NOTIF-${id}`, category, inbound_id: evaluation.inbound_id,
        warehouse_id: warehouseId, severity: 'FINAL',
        message: category === 'delivery_delay'
          ? 'Keterlambatan pengiriman final pada referensi inbound.'
          : 'Selisih jumlah penerimaan final pada referensi inbound.',
        source: 'inbound.exception.evaluation', data_status: 'CANDIDATE', as_of: asOf,
      });
    }
    if (evaluation.open_overdue) {
      const id = createHash('sha256')
        .update(JSON.stringify(['open_overdue', evaluation.inbound_id, warehouseId, asOf, 'OPEN']))
        .digest('hex').slice(0, 24);
      items.push({
        notification_id: `NOTIF-${id}`, category: 'open_overdue', inbound_id: evaluation.inbound_id,
        warehouse_id: warehouseId, severity: 'OPEN',
        message: 'Janji supplier lewat dari tanggal kebutuhan dan belum final.',
        source: 'inbound.exception.evaluation', data_status: 'CANDIDATE', as_of: asOf,
      });
    }
    return items;
  });
}

export function createInboundNotificationRouter(dependencies: InboundNotificationRouterDependencies) {
  const router = Router();

  router.get('/inbound/notifications', dependencies.authenticate, async (req, res, next) => {
    try {
      const parsed = querySchema.safeParse(req.query);
      if (!parsed.success) throw new BadRequestError('Filter notifikasi tidak valid.', 'INVALID_NOTIFICATION_QUERY');
      authorize(req, parsed.data.warehouse_id);
      const asOf = parsed.data.as_of ?? todayJakarta();
      const pool = dependencies.getPool();
      const inbound = await pool.query<{
        id: string; source_ref: string; requested_date: string; expected_quantity: string;
      }>(
        `SELECT id::text AS id, source_ref, to_char(requested_date,'YYYY-MM-DD') AS requested_date,
                expected_quantity::text AS expected_quantity
         FROM inbound_references WHERE warehouse_id=$1 AND mode='UJI'
         ORDER BY requested_date, source_ref`,
        [parsed.data.warehouse_id],
      );
      const commitments = await pool.query<CommitmentEventInput & { inbound_id: string }>(
        `SELECT ce.inbound_id::text, ce.event_ref, ce.event_type,
                to_char(ce.promised_date,'YYYY-MM-DD') AS promised_date,
                to_char(ce.event_at,'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM') AS event_at
         FROM commitment_events ce JOIN inbound_references ir ON ir.id=ce.inbound_id
         WHERE ir.warehouse_id=$1 AND ir.mode='UJI' ORDER BY ce.event_at, ce.event_ref`,
        [parsed.data.warehouse_id],
      );
      const receipts = await pool.query<ReceivingEventInput & { inbound_id: string }>(
        `SELECT re.inbound_id::text, re.event_ref, re.received_quantity::text,
                to_char(re.received_at,'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM') AS received_at,
                re.is_closing, re.closing_reference
         FROM receiving_events re JOIN inbound_references ir ON ir.id=re.inbound_id
         WHERE ir.warehouse_id=$1 AND ir.mode='UJI' ORDER BY re.received_at, re.event_ref`,
        [parsed.data.warehouse_id],
      );
      const byInbound = <T extends { inbound_id: string }>(rows: T[]) => {
        const map = new Map<string, T[]>();
        for (const row of rows) {
          const list = map.get(row.inbound_id) ?? [];
          list.push(row); map.set(row.inbound_id, list);
        }
        return map;
      };
      const commitmentMap = byInbound(commitments.rows);
      const receiptMap = byInbound(receipts.rows);
      const inputs: InboundExceptionInput[] = inbound.rows.map((row) => ({
        inbound_id: row.id, requested_date: row.requested_date,
        expected_quantity: row.expected_quantity,
        commitment_events: (commitmentMap.get(row.id) ?? []).map(({ inbound_id: _ignored, ...event }) => event),
        receiving_events: (receiptMap.get(row.id) ?? []).map(({ inbound_id: _ignored, ...event }) => event),
        as_of: asOf,
      }));
      const derived = deriveInboundNotifications(inputs, parsed.data.warehouse_id, asOf);
      let stateById = new Map<string, { notification_id: string; status: string; created_at: Date }>();
      let persistenceStatus: 'PERSISTED' | 'PENDING_MIGRATION_017' = 'PERSISTED';
      if (derived.length > 0) {
        try {
          for (const item of derived) {
            await pool.query(
              `INSERT INTO inbound_notifications
                 (notification_id, warehouse_id, inbound_id, category, severity, message, status, as_of)
               VALUES ($1,$2,$3,$4,$5,$6,'NEW',$7)
               ON CONFLICT (notification_id) DO NOTHING`,
              [item.notification_id, item.warehouse_id, item.inbound_id, item.category,
                item.severity, item.message, asOf],
            );
          }
          const ids = derived.map((item) => item.notification_id);
          const stored = await pool.query<{ notification_id: string; status: string; created_at: Date }>(
            `SELECT notification_id, status, created_at FROM inbound_notifications
             WHERE notification_id = ANY($1::text[])`, [ids],
          );
          stateById = new Map(stored.rows.map((row) => [row.notification_id, row]));
        } catch (err) {
          // Migrasi 017 menunggu approval schema owner; kembalikan notifikasi turunan deterministik tanpa 500.
          if ((err as { code?: string })?.code !== '42P01') throw err;
          persistenceStatus = 'PENDING_MIGRATION_017';
        }
      }
      const items = derived.map((item) => ({
        ...item,
        status: stateById.get(item.notification_id)?.status ?? 'NEW',
        created_at: stateById.get(item.notification_id)?.created_at.toISOString() ?? null,
      }));
      await appendAuditEvent(pool as never, {
        actorId: req.authContext?.actor.accountId ?? 'unknown',
        warehouseId: parsed.data.warehouse_id, mode: 'UJI', batchId: null,
        action: 'notification.read', outcome: 'SUCCESS', correlationId: req.correlationId,
        contextSafe: { warehouse_id: parsed.data.warehouse_id, notification_count: items.length },
      });
      res.json({
        data: {
          items, warehouse_id: parsed.data.warehouse_id, as_of: asOf,
          data_status: 'CANDIDATE', contract_status: 'CANDIDATE', source_status: 'DB_DOMAIN',
          persistence_status: persistenceStatus,
          source: 'inbound.exception.evaluation',
        },
        meta: { correlation_id: req.correlationId },
      });
    } catch (error) { next(error); }
  });

  return router;
}
