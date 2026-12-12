import { Router, type Request, type RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { isUseCaseRoleAllowed } from '../../auth/auth.middleware.js';
import { BadRequestError, ForbiddenError } from '../../errors/app-error.js';
import {
  evaluateInboundExceptions,
  projectInboundException,
  summarizeInboundExceptions,
  type CommitmentEventInput,
  type InboundExceptionInput,
  type ReceivingEventInput,
} from './inbound-exception.js';

export interface InboundExceptionRouterDependencies {
  getPool: () => Pool;
  authenticate: RequestHandler;
}

const querySchema = z.object({
  warehouse_id: z.string().uuid(),
  mode: z.enum(['ACTUAL', 'UJI']).default('UJI'),
  as_of: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strict();

function authorize(req: Request, warehouseId: string, mode: 'ACTUAL' | 'UJI'): void {
  const session = req.authContext;
  if (!session) throw new ForbiddenError();
  if (!isUseCaseRoleAllowed('UC-04', session.actor.role)) throw new ForbiddenError();
  if (!session.actor.warehouses.some((warehouse) => warehouse.id === warehouseId)) {
    throw new ForbiddenError('Gudang berada di luar assignment sesi.');
  }
  if (mode !== 'UJI') throw new BadRequestError('Mode ACTUAL tidak diizinkan.', 'MODE_NOT_ENABLED');
}

function todayJakarta(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date());
}

export function createInboundExceptionRouter(dependencies: InboundExceptionRouterDependencies) {
  const router = Router();

  router.get('/inbound/exceptions', dependencies.authenticate, async (req, res, next) => {
    try {
      const parsed = querySchema.safeParse(req.query);
      if (!parsed.success) throw new BadRequestError('Filter exception inbound tidak valid.', 'INVALID_EXCEPTION_QUERY');
      const { warehouse_id: warehouseId, mode } = parsed.data;
      authorize(req, warehouseId, mode);
      const asOf = parsed.data.as_of ?? todayJakarta();

      const inbound = await dependencies.getPool().query<{
        id: string; source_ref: string; requested_date: string; expected_quantity: string;
      }>(
        `SELECT id::text AS id, source_ref, to_char(requested_date,'YYYY-MM-DD') AS requested_date,
                expected_quantity::text AS expected_quantity
         FROM inbound_references WHERE warehouse_id=$1 AND mode=$2
         ORDER BY requested_date, source_ref`,
        [warehouseId, mode],
      );
      const commitments = await dependencies.getPool().query<CommitmentEventInput & { inbound_id: string }>(
        `SELECT ce.inbound_id::text, ce.event_ref, ce.event_type,
                to_char(ce.promised_date,'YYYY-MM-DD') AS promised_date,
                to_char(ce.event_at,'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM') AS event_at
         FROM commitment_events ce JOIN inbound_references ir ON ir.id=ce.inbound_id
         WHERE ir.warehouse_id=$1 AND ir.mode=$2
         ORDER BY ce.event_at, ce.event_ref`,
        [warehouseId, mode],
      );
      const receipts = await dependencies.getPool().query<ReceivingEventInput & { inbound_id: string }>(
        `SELECT re.inbound_id::text, re.event_ref, re.received_quantity::text,
                to_char(re.received_at,'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM') AS received_at,
                re.is_closing, re.closing_reference
         FROM receiving_events re JOIN inbound_references ir ON ir.id=re.inbound_id
         WHERE ir.warehouse_id=$1 AND ir.mode=$2
         ORDER BY re.received_at, re.event_ref`,
        [warehouseId, mode],
      );
      const byInbound = <T extends { inbound_id: string }>(rows: T[]) => {
        const map = new Map<string, T[]>();
        for (const row of rows) {
          const list = map.get(row.inbound_id) ?? [];
          list.push(row);
          map.set(row.inbound_id, list);
        }
        return map;
      };
      const commitmentMap = byInbound(commitments.rows);
      const receiptMap = byInbound(receipts.rows);
      const inputs: InboundExceptionInput[] = inbound.rows.map((row) => ({
        inbound_id: row.id,
        requested_date: row.requested_date,
        expected_quantity: row.expected_quantity,
        commitment_events: (commitmentMap.get(row.id) ?? []).map(({ inbound_id: _ignored, ...event }) => event),
        receiving_events: (receiptMap.get(row.id) ?? []).map(({ inbound_id: _ignored, ...event }) => event),
        as_of: asOf,
      }));
      const evaluations = evaluateInboundExceptions(inputs);
      res.json({
        data: {
          items: evaluations.map(projectInboundException),
          summary: summarizeInboundExceptions(evaluations),
          as_of: asOf,
          warehouse_id: warehouseId,
          data_status: 'UJI',
          contract_status: 'PROPOSED',
          open_decisions: [
            'OD-06: basis tanggal delay, validitas penutup, dan koreksi receiving masih OPEN.',
          ],
        },
        meta: { correlation_id: req.correlationId },
      });
    } catch (error) { next(error); }
  });

  return router;
}
