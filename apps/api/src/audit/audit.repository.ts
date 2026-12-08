import type { PoolClient } from 'pg';

export interface AuditEventInput {
  actorId: string;
  warehouseId: string;
  mode: 'UJI';
  batchId: string;
  action: 'IMPORT_STAGED' | 'IMPORT_VALIDATED' | 'IMPORT_CANCELLED';
  outcome: 'SUCCESS' | 'CANCELLED';
  correlationId: string;
  contextSafe: Record<string, string | number | boolean | null>;
}

/** Insert-only repository. Payload ini sengaja tidak menerima raw file atau secret. */
export async function appendAuditEvent(client: PoolClient, event: AuditEventInput): Promise<void> {
  await client.query(
    `INSERT INTO audit_events
      (actor_id, warehouse_id, mode, batch_id, action, outcome, correlation_id, context_safe)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [event.actorId, event.warehouseId, event.mode, event.batchId, event.action,
      event.outcome, event.correlationId, JSON.stringify(event.contextSafe)],
  );
}
