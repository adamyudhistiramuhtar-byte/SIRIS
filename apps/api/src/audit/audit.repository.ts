import type { Pool, PoolClient } from 'pg';

export const CANONICAL_AUDIT_ACTIONS = ['import.stage', 'import.validate', 'import.commit', 'import.cancel'] as const;
export const LEGACY_AUDIT_ACTIONS = ['IMPORT_STAGED', 'IMPORT_VALIDATED', 'IMPORT_COMMITTED', 'IMPORT_CANCELLED'] as const;
export const AUDIT_ACTIONS = [...CANONICAL_AUDIT_ACTIONS, ...LEGACY_AUDIT_ACTIONS] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

const CANONICAL_BY_LEGACY: Partial<Record<AuditAction, (typeof CANONICAL_AUDIT_ACTIONS)[number]>> = {
  IMPORT_STAGED: 'import.stage',
  IMPORT_VALIDATED: 'import.validate',
  IMPORT_COMMITTED: 'import.commit',
  IMPORT_CANCELLED: 'import.cancel',
};

export function canonicalAuditAction(action: AuditAction): AuditAction {
  return CANONICAL_BY_LEGACY[action] ?? action;
}

export const AUDIT_OUTCOMES = ['SUCCESS', 'FAILURE', 'CANCELLED', 'DENIED'] as const;
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

export interface AuditEventInput {
  actorId: string;
  warehouseId: string;
  mode: 'UJI';
  batchId: string | null;
  action: AuditAction;
  outcome: AuditOutcome;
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

/**
 * Mencatat event audit pada transaksi baru, dipisah dari transaksi operasi yang
 * sedang rollback, sehingga kegagalan operasi tidak ikut terhapus dari jejak audit.
 */
export async function recordAuditEvent(pool: Pool, event: AuditEventInput): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await appendAuditEvent(client, event);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
