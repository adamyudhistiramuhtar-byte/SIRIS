import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService, sha256 } from './auth.service.js';
import type { AuthRepository, AuthSessionRecord } from './auth.types.js';
import { hashPassword } from './password.js';

class MemoryAuthRepository implements AuthRepository {
  user = {
    id: 'u-1',
    username: 'uji_purchasing',
    passwordHash: '',
    displayName: 'Purchasing UJI',
    role: 'PURCHASING' as const,
  };
  session: AuthSessionRecord | null = null;
  revoked = false;
  touched = false;

  async findActiveUser(username: string) {
    return username === this.user.username ? this.user : null;
  }
  async createSession(input: {
    userId: string;
    tokenHash: string;
    csrfHash: string;
    expiresAt: Date;
  }) {
    this.session = {
      sessionId: 's-1',
      csrfHash: input.csrfHash,
      expiresAt: input.expiresAt,
      actor: {
        accountId: input.userId,
        username: this.user.username,
        displayName: this.user.displayName,
        role: this.user.role,
        warehouses: [{ id: 'w-1', code: 'WH-01', name: 'Gudang UJI' }],
      },
    };
    this.tokenHash = input.tokenHash;
  }
  tokenHash = '';
  async findSession(tokenHash: string) {
    return tokenHash === this.tokenHash ? this.session : null;
  }
  async touchSession() {
    this.touched = true;
  }
  async revokeSession(tokenHash: string) {
    if (tokenHash === this.tokenHash) this.revoked = true;
  }
}

describe('UJI authentication service', () => {
  let repository: MemoryAuthRepository;
  let service: AuthService;

  beforeEach(async () => {
    repository = new MemoryAuthRepository();
    repository.user.passwordHash = await hashPassword('correct horse battery');
    service = new AuthService(repository, 8);
  });

  it('creates an opaque session and resolves its server-side role and warehouse', async () => {
    const result = await service.login('uji_purchasing', 'correct horse battery');
    expect(result.token).not.toContain('PURCHASING');
    expect(result.session.actor.role).toBe('PURCHASING');
    expect(result.session.actor.warehouses[0]?.id).toBe('w-1');
    await expect(service.authenticate(result.token)).resolves.toMatchObject({
      session: { actor: { role: 'PURCHASING' } },
    });
    expect(repository.touched).toBe(true);
  });

  it('rejects unknown users and incorrect passwords with the same authorization failure', async () => {
    await expect(service.login('missing', 'anything')).rejects.toMatchObject({ statusCode: 401 });
    await expect(service.login('uji_purchasing', 'incorrect')).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it('rejects invalid, expired, and revoked sessions', async () => {
    await expect(service.authenticate(undefined)).rejects.toMatchObject({ statusCode: 401 });
    const result = await service.login('uji_purchasing', 'correct horse battery');
    repository.session!.expiresAt = new Date(Date.now() - 1);
    await expect(service.authenticate(result.token)).rejects.toMatchObject({ statusCode: 401 });
    repository.session!.expiresAt = new Date(Date.now() + 60_000);
    repository.tokenHash = sha256('other token');
    await expect(service.authenticate(result.token)).rejects.toMatchObject({ statusCode: 401 });
  });

  it('requires a same-value CSRF cookie and header bound to the server session', async () => {
    const result = await service.login('uji_purchasing', 'correct horse battery');
    expect(service.verifyCsrf(result.session, result.csrf, result.csrf)).toBe(true);
    expect(service.verifyCsrf(result.session, result.csrf, 'other')).toBe(false);
    expect(service.verifyCsrf(result.session, 'other', 'other')).toBe(false);
  });

  it('revokes the session token hash on logout', async () => {
    const result = await service.login('uji_purchasing', 'correct horse battery');
    await service.logout(sha256(result.token));
    expect(repository.revoked).toBe(true);
  });
});
