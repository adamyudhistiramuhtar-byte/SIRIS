import { describe, it, expect, vi } from 'vitest';
import { createAuthorizer, createStageAuthorizerAdapter } from '../auth/authorizer.js';
import type { AuthActor } from '../auth/auth-types.js';

const actor = (overrides: Partial<AuthActor> = {}): AuthActor => ({
  accountId: 'u-1',
  role: 'PURCHASING',
  warehouseIds: ['WH-01'],
  active: true,
  ...overrides,
});

describe('SRS-48 authorizer (deny-by-default)', () => {
  it('menolak tanpa aktor', () => {
    const az = createAuthorizer();
    expect(az.authorize({ actor: null, action: 'import:stage', scope: { mode: 'UJI', warehouseId: 'WH-01' } })).toEqual({
      allowed: false,
      reason: 'DENY_NO_ACTOR',
    });
  });

  it('menolak aktor tidak aktif atau sesi dicabut', () => {
    const az = createAuthorizer();
    expect(az.authorize({ actor: actor({ active: false }), action: 'import:stage', scope: { mode: 'UJI', warehouseId: 'WH-01' } }).reason).toBe('DENY_INACTIVE');
    expect(az.authorize({ actor: actor({ sessionRevoked: true }), action: 'import:stage', scope: { mode: 'UJI', warehouseId: 'WH-01' } }).reason).toBe('DENY_REVOKED');
  });

  it('menolak gudang di luar assignment', () => {
    const az = createAuthorizer();
    const decision = az.authorize({ actor: actor(), action: 'import:stage', scope: { mode: 'UJI', warehouseId: 'WH-99' } });
    expect(decision).toEqual({ allowed: false, reason: 'DENY_WAREHOUSE' });
  });

  it('menolak mode selain UJI', () => {
    const az = createAuthorizer();
    expect(az.authorize({ actor: actor(), action: 'import:stage', scope: { mode: 'ACTUAL', warehouseId: 'WH-01' } }).reason).toBe('DENY_MODE');
  });

  it('menolak role yang tidak punya aksi', () => {
    const az = createAuthorizer();
    expect(az.authorize({ actor: actor({ role: 'MANAGEMENT' }), action: 'import:stage', scope: { mode: 'UJI', warehouseId: 'WH-01' } }).reason).toBe('DENY_ROLE');
  });

  it('menolak mutasi batch milik orang lain', () => {
    const az = createAuthorizer();
    const decision = az.authorize({ actor: actor(), action: 'batch:mutate', scope: { mode: 'UJI', warehouseId: 'WH-01', batchOwnerId: 'u-2' } });
    expect(decision.reason).toBe('DENY_OBJECT_OWNERSHIP');
  });

  it.each(['import:validate', 'import:preview', 'import:commit', 'import:read', 'batch:read', 'batch:mutate'] as const)(
    'menolak %s ketika warehouse atau owner tidak tersedia',
    (action) => {
      const az = createAuthorizer();
      expect(az.authorize({ actor: actor(), action, scope: { mode: 'UJI' } }).allowed).toBe(false);
      expect(az.authorize({ actor: actor(), action, scope: { mode: 'UJI', warehouseId: 'WH-01' } }).allowed).toBe(false);
      expect(az.authorize({ actor: actor(), action, scope: { mode: 'UJI', warehouseId: 'WH-01', batchOwnerId: 'u-1' } }).allowed).toBe(true);
    },
  );

  it('menolak staging tanpa warehouse', () => {
    expect(createAuthorizer().authorize({ actor: actor(), action: 'import:stage', scope: { mode: 'UJI' } }).allowed).toBe(false);
  });

  it('mengizinkan akses sah', () => {
    const az = createAuthorizer();
    expect(az.authorize({ actor: actor(), action: 'import:stage', scope: { mode: 'UJI', warehouseId: 'WH-01' } })).toEqual({
      allowed: true,
      reason: 'ALLOWED',
    });
  });
});

describe('SRS-48 pengecualian MANAGEMENT pada batch:read', () => {
  const management = (overrides: Partial<AuthActor> = {}): AuthActor =>
    actor({ accountId: 'mgr-1', role: 'MANAGEMENT', warehouseIds: ['WH-01'], ...overrides });

  it('mengizinkan MANAGEMENT membaca batch milik owner lain (baca-saja)', () => {
    const az = createAuthorizer();
    const decision = az.authorize({
      actor: management(),
      action: 'batch:read',
      scope: { mode: 'UJI', warehouseId: 'WH-01', batchOwnerId: 'u-2' },
    });
    expect(decision).toEqual({ allowed: true, reason: 'ALLOWED' });
  });

  it('mengizinkan MANAGEMENT membaca batch miliknya sendiri', () => {
    const az = createAuthorizer();
    const decision = az.authorize({
      actor: management(),
      action: 'batch:read',
      scope: { mode: 'UJI', warehouseId: 'WH-01', batchOwnerId: 'mgr-1' },
    });
    expect(decision).toEqual({ allowed: true, reason: 'ALLOWED' });
  });

  it('tetap menolak MANAGEMENT tanpa batchOwnerId (fail-closed)', () => {
    const az = createAuthorizer();
    const decision = az.authorize({
      actor: management(),
      action: 'batch:read',
      scope: { mode: 'UJI', warehouseId: 'WH-01' },
    });
    expect(decision).toEqual({ allowed: false, reason: 'DENY_OBJECT_OWNERSHIP' });
  });

  it('tetap menolak MANAGEMENT bila warehouse di luar penugasan', () => {
    const az = createAuthorizer();
    const decision = az.authorize({
      actor: management(),
      action: 'batch:read',
      scope: { mode: 'UJI', warehouseId: 'WH-99', batchOwnerId: 'u-2' },
    });
    expect(decision).toEqual({ allowed: false, reason: 'DENY_WAREHOUSE' });
  });

  it.each(['import:stage', 'import:validate', 'import:preview', 'import:commit', 'import:read', 'batch:mutate'] as const)(
    'menolak MANAGEMENT pada %s meskipun owner tersedia',
    (action) => {
      const az = createAuthorizer();
      const decision = az.authorize({
        actor: management(),
        action,
        scope: { mode: 'UJI', warehouseId: 'WH-01', batchOwnerId: 'u-2' },
      });
      expect(decision.reason).toBe('DENY_ROLE');
    },
  );

  it.each(['PURCHASING', 'WAREHOUSE', 'PRODUCTION'] as const)(
    'menolak %s membaca batch milik owner lain',
    (role) => {
      const az = createAuthorizer();
      const decision = az.authorize({
        actor: actor({ role }),
        action: 'batch:read',
        scope: { mode: 'UJI', warehouseId: 'WH-01', batchOwnerId: 'u-2' },
      });
      expect(decision.reason).toBe('DENY_OBJECT_OWNERSHIP');
    },
  );

  it.each(['PURCHASING', 'WAREHOUSE', 'PRODUCTION'] as const)(
    'mengizinkan %s membaca batch miliknya sendiri',
    (role) => {
      const az = createAuthorizer();
      const decision = az.authorize({
        actor: actor({ role, accountId: 'u-1' }),
        action: 'batch:read',
        scope: { mode: 'UJI', warehouseId: 'WH-01', batchOwnerId: 'u-1' },
      });
      expect(decision).toEqual({ allowed: true, reason: 'ALLOWED' });
    },
  );
});

describe('SRS-48 StageAuthorizer adapter (PR #27 handoff)', () => {
  it('mengembalikan actor id/role/warehouse_ids dari sesi tervalidasi', async () => {
    const az = createAuthorizer();
    const adapter = createStageAuthorizerAdapter(async () => actor({ warehouseIds: ['WH-01', 'WH-02'] }), az);
    await expect(adapter.authorizeStage({ kind: 'STOCK', warehouse_id: 'WH-01', mode: 'UJI' })).resolves.toEqual({
      actor_id: 'u-1',
      role: 'PURCHASING',
      warehouse_ids: ['WH-01', 'WH-02'],
    });
  });

  it('menolak staging tanpa aktor/sesi', async () => {
    const az = createAuthorizer();
    const adapter = createStageAuthorizerAdapter(async () => null, az);
    await expect(adapter.authorizeStage({ kind: 'STOCK', warehouse_id: 'WH-01', mode: 'UJI' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      statusCode: 403,
    });
  });

  it('tidak mempercayai actor dari payload; actor hanya dari resolver', async () => {
    const az = createAuthorizer();
    const resolver = vi.fn(async () => actor({ accountId: 'session-user' }));
    const adapter = createStageAuthorizerAdapter(resolver, az);
    const result = await adapter.authorizeStage({ kind: 'STOCK', warehouse_id: 'WH-01', mode: 'UJI' });
    expect(result.actor_id).toBe('session-user');
    expect(resolver).toHaveBeenCalledTimes(1);
  });

  it('menolak warehouse_id di luar penugasan sesi meskipun dikirim pemanggil', async () => {
    const az = createAuthorizer();
    const adapter = createStageAuthorizerAdapter(async () => actor({ warehouseIds: ['WH-01'] }), az);
    await expect(adapter.authorizeStage({ kind: 'STOCK', warehouse_id: 'WH-99', mode: 'UJI' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      statusCode: 403,
      details: [{ code: 'DENY_WAREHOUSE' }],
    });
  });
});
