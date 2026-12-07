import { beforeEach, describe, expect, it } from 'vitest';
import { createUjiWorkbenchService } from '../modules/uji-workbench/uji-workbench.service.js';

describe('UJI workbench application service', () => {
  let service: ReturnType<typeof createUjiWorkbenchService>;

  beforeEach(() => {
    service = createUjiWorkbenchService();
  });

  it('serves each normalized import fixture from the backend service', () => {
    expect(service.model('UC-01').rows).toHaveLength(2);
    expect(service.model('UC-02').rows).toHaveLength(2);
    expect(service.model('UC-03').rows).toHaveLength(2);
    expect(service.model('UC-09').rows).toHaveLength(2);
    expect(service.model('UC-10').rows).toHaveLength(2);
    expect(service.model('UC-01').mode).toBe('UJI');
  });

  it('validates the five normalized UJI fixture kinds through UC-16 business rules', async () => {
    for (const kind of ['EXPECTED', 'COMMITMENT', 'RECEIVING', 'STOCK', 'COUNT'] as const) {
      const result = await service.validateImport(kind) as { status: string; rowCount: number; fingerprint: string };
      expect(result.status, kind).toBe('VALID');
      expect(result.rowCount, kind).toBe(2);
      expect(result.fingerprint, kind).toMatch(/^[a-f0-9]{64}$/);
    }
  });

  it('returns reproducible business findings for negative fixture cases', async () => {
    for (const kind of ['EXPECTED', 'COMMITMENT', 'RECEIVING', 'STOCK', 'COUNT'] as const) {
      const result = await service.validateImport(kind, 'negative') as { status: string; errorCount: number; selected_case: { case_id: string } };
      expect(result.status, kind).toBe('INVALID');
      expect(result.errorCount, kind).toBeGreaterThan(0);
      expect(result.selected_case.case_id, kind).toMatch(/^UJI-/);
    }
  });

  it('computes a read-only stock reconciliation and a deterministic UJI metric view', () => {
    expect(service.model('UC-12').viewOnly).toBe(true);
    expect(service.model('UC-12').rows).toHaveLength(2);
    expect(service.model('UC-13').rows[0]).toMatchObject({ status: 'CONTOH SIMULASI SINTETIS' });
    expect(service.model('UC-14').rows.length).toBeGreaterThan(0);
  });

  it('restricts workbench route data using the UJI role matrix', () => {
    expect(service.canAccess('PURCHASING', 'UC-01')).toBe(true);
    expect(service.canAccess('WAREHOUSE', 'UC-01')).toBe(false);
    expect(service.canAccess('PRODUCTION', 'UC-06')).toBe(true);
    expect(service.canAccess('MANAGEMENT', 'UC-14')).toBe(true);
  });

  it('exposes a titled, labeled UJI model for every navigable use case', () => {
    for (let number = 1; number <= 15; number += 1) {
      const ucId = `UC-${String(number).padStart(2, '0')}`;
      const model = service.model(ucId);
      expect(model.title, ucId).not.toBe(ucId);
      expect(model.mode, ucId).toBe('UJI');
      expect(model.capability, ucId).toContain('UJI');
      expect(model.source, ucId).toBeTruthy();
      expect(model.columns, ucId).toBeInstanceOf(Array);
    }
  });

  it('records validation audit events without source row values and resets repeatable UJI state', async () => {
    await service.validateImport('EXPECTED');
    const audit = service.model('UC-15').rows;
    expect(audit).toHaveLength(1);
    expect(audit[0]).toHaveProperty('action', 'VALIDATE_IMPORT');
    expect(JSON.stringify(audit)).not.toContain('UJI-MAT-01');
    expect(service.reset()).toEqual({ status: 'RESET', clearedAuditEvents: 1 });
    expect(service.model('UC-15').rows).toHaveLength(0);
  });
});
