import { describe, expect, it } from 'vitest';
import { ForbiddenError, UnauthorizedError } from '../errors/app-error.js';
import { requireAssignedWarehouse, requireRole, requireUseCaseAccess } from './auth.middleware.js';
import type { AuthSessionRecord } from './auth.types.js';
import type { Request, Response, NextFunction } from 'express';

function invoke(
  handler: (req: Request, res: Response, next: NextFunction) => unknown,
  req: Partial<Request>,
) {
  return new Promise<void>((resolve, reject) =>
    handler(req as Request, {} as Response, (error?: unknown) =>
      error ? reject(error) : resolve(),
    ),
  );
}

const session = (role: AuthSessionRecord['actor']['role']): AuthSessionRecord => ({
  sessionId: 'session',
  csrfHash: '0'.repeat(64),
  expiresAt: new Date(Date.now() + 60_000),
  actor: {
    accountId: 'actor',
    username: 'uji_test',
    displayName: 'UJI',
    role,
    warehouses: [{ id: 'wh-01', code: 'WH-01', name: 'Gudang UJI' }],
  },
});

describe('backend authorization boundaries', () => {
  it('requires a trusted session actor before checking role', async () => {
    await expect(invoke(requireRole('PURCHASING'), {})).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(
      invoke(requireRole('WAREHOUSE'), { authContext: session('PURCHASING') }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      invoke(requireRole('PURCHASING'), { authContext: session('PURCHASING') }),
    ).resolves.toBeUndefined();
  });

  it('preserves the role matrix for user-facing use cases and keeps UC-16 private', async () => {
    const roleCases: Record<string, AuthSessionRecord['actor']['role'][]> = {
      'UC-01': ['PURCHASING'],
      'UC-02': ['PURCHASING'],
      'UC-03': ['WAREHOUSE'],
      'UC-04': ['PURCHASING', 'WAREHOUSE'],
      'UC-05': ['PURCHASING', 'WAREHOUSE'],
      'UC-06': ['PURCHASING', 'PRODUCTION'],
      'UC-07': ['PURCHASING', 'WAREHOUSE'],
      'UC-08': ['PURCHASING', 'MANAGEMENT'],
      'UC-09': ['WAREHOUSE'],
      'UC-10': ['WAREHOUSE'],
      'UC-11': ['WAREHOUSE'],
      'UC-12': ['WAREHOUSE'],
      'UC-13': ['WAREHOUSE', 'MANAGEMENT'],
      'UC-14': ['WAREHOUSE', 'MANAGEMENT'],
      'UC-15': ['WAREHOUSE'],
    };
    for (const [ucId, allowed] of Object.entries(roleCases)) {
      for (const role of ['PURCHASING', 'WAREHOUSE', 'PRODUCTION', 'MANAGEMENT'] as const) {
        const action = invoke(requireUseCaseAccess(ucId), { authContext: session(role) });
        if (allowed.includes(role)) await expect(action).resolves.toBeUndefined();
        else await expect(action).rejects.toBeInstanceOf(ForbiddenError);
      }
    }
    await expect(
      invoke(requireUseCaseAccess('UC-16'), { authContext: session('PURCHASING') }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('checks requested warehouse against server-resolved assignments', async () => {
    const guard = requireAssignedWarehouse((req) => req.params.warehouseId);
    await expect(
      invoke(guard, { authContext: session('WAREHOUSE'), params: { warehouseId: 'wh-01' } }),
    ).resolves.toBeUndefined();
    await expect(
      invoke(guard, { authContext: session('WAREHOUSE'), params: { warehouseId: 'wh-02' } }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
