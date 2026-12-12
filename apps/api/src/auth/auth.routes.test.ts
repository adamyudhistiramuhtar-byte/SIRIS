import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorHandler } from '../middleware/error-handler.js';
import { createAuthRouter } from './auth.routes.js';
import { createRequireAuth, requireRole } from './auth.middleware.js';
import type { AuthRepository, AuthSessionRecord } from './auth.types.js';
import { hashPassword } from './password.js';
import { sha256 } from './auth.service.js';

class TestAuthRepository implements AuthRepository {
  passwordHash = '';
  tokenHash = '';
  revoked = false;
  revokedTokens: string[] = [];
  expiry = new Date(Date.now() + 60_000);
  async findActiveUser(username: string) {
    return username === 'uji_purchasing'
      ? {
          id: 'u-1',
          username,
          passwordHash: this.passwordHash,
          displayName: 'Purchasing UJI',
          role: 'PURCHASING' as const,
        }
      : null;
  }
  async createSession(input: {
    userId: string;
    tokenHash: string;
    csrfHash: string;
    expiresAt: Date;
  }) {
    this.tokenHash = input.tokenHash;
    this.expiry = input.expiresAt;
    this.csrfHash = input.csrfHash;
    this.revoked = false;
  }
  csrfHash = '';
  async findSession(tokenHash: string): Promise<AuthSessionRecord | null> {
    if (tokenHash !== this.tokenHash || this.revoked || this.expiry.getTime() <= Date.now())
      return null;
    return {
      sessionId: 's-1',
      csrfHash: this.csrfHash,
      expiresAt: this.expiry,
      actor: {
        accountId: 'u-1',
        username: 'uji_purchasing',
        displayName: 'Purchasing UJI',
        role: 'PURCHASING',
        warehouses: [{ id: 'w-1', code: 'WH-01', name: 'Gudang UJI' }],
      },
    };
  }
  async touchSession() {}
  async revokeSession(tokenHash: string) {
    this.revokedTokens.push(tokenHash);
    if (tokenHash === this.tokenHash) this.revoked = true;
  }
}

describe('auth HTTP routes and backend access middleware', () => {
  let repository: TestAuthRepository;
  let app: express.Express;
  const setCookies = (response: request.Response): string[] => {
    const header = response.headers['set-cookie'];
    return Array.isArray(header) ? header : header ? [header] : [];
  };
  beforeEach(async () => {
    repository = new TestAuthRepository();
    repository.passwordHash = await hashPassword('correct horse battery');
    app = express();
    app.use(express.json());
    app.use(createAuthRouter({ enabled: true, repository: () => repository }));
    app.get(
      '/protected/purchasing',
      createRequireAuth(repository, true),
      requireRole('PURCHASING'),
      (_req, res) => res.json({ ok: true }),
    );
    app.get(
      '/protected/warehouse',
      createRequireAuth(repository, true),
      requireRole('WAREHOUSE'),
      (_req, res) => res.json({ ok: true }),
    );
    app.use(errorHandler);
  });

  it('rejects unauthenticated, invalid, and expired sessions', async () => {
    await request(app).get('/auth/session').expect(401);
    await request(app).get('/auth/session').set('Cookie', 'siris_session=invalid').expect(401);
    const login = await request(app)
      .post('/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ username: 'uji_purchasing', password: 'correct horse battery' })
      .expect(200);
    expect(login.body.data.actor).toMatchObject({ role: 'PURCHASING', username: 'uji_purchasing' });
    expect(login.body.data.actor).not.toHaveProperty('password_hash');
    const cookies = setCookies(login);
    const sessionCookie = cookies
      .find((cookie) => cookie.startsWith('siris_session='))!
      .split(';')[0];
    repository.expiry = new Date(Date.now() - 1);
    await request(app).get('/auth/session').set('Cookie', sessionCookie).expect(401);
  });

  it('takes role from the server session and denies cross-role access', async () => {
    const login = await request(app)
      .post('/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ username: 'uji_purchasing', password: 'correct horse battery' })
      .expect(200);
    const cookie = setCookies(login)
      .find((value) => value.startsWith('siris_session='))!
      .split(';')[0];
    await request(app).get('/protected/purchasing').set('Cookie', cookie).expect(200);
    await request(app).get('/protected/warehouse').set('Cookie', cookie).expect(403);
  });

  it('revokes and clears the prior session after a failed second login', async () => {
    const login = await request(app)
      .post('/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ username: 'uji_purchasing', password: 'correct horse battery' })
      .expect(200);
    const cookies = setCookies(login);
    const sessionCookie = cookies
      .find((cookie) => cookie.startsWith('siris_session='))!
      .split(';')[0];

    const failedLogin = await request(app)
      .post('/auth/login')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', cookies.map((cookie) => cookie.split(';')[0]).join('; '))
      .send({ username: 'uji_purchasing', password: 'incorrect password' })
      .expect(401);

    expect(setCookies(failedLogin)).toEqual(expect.arrayContaining([
      expect.stringContaining('siris_session=;'),
      expect.stringContaining('siris_csrf=;'),
    ]));
    await request(app).get('/auth/session').set('Cookie', sessionCookie).expect(401);
    expect(repository.revoked).toBe(true);
  });

  it('revokes the prior session after a successful second login', async () => {
    const firstLogin = await request(app)
      .post('/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ username: 'uji_purchasing', password: 'correct horse battery' })
      .expect(200);
    const firstCookies = setCookies(firstLogin);
    const firstSessionCookie = firstCookies.find((value) => value.startsWith('siris_session='))!;
    const firstToken = decodeURIComponent(firstSessionCookie.split(';')[0].split('=')[1]);

    const secondLogin = await request(app)
      .post('/auth/login')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', firstCookies.map((cookie) => cookie.split(';')[0]).join('; '))
      .send({ username: 'uji_purchasing', password: 'correct horse battery' })
      .expect(200);
    const secondSessionCookie = setCookies(secondLogin).find((value) =>
      value.startsWith('siris_session='),
    )!;
    expect(secondSessionCookie).not.toBe(firstSessionCookie);
    expect(repository.revokedTokens).toContain(sha256(firstToken));
  });

  it('requires CSRF proof and revokes the session on logout', async () => {
    const login = await request(app)
      .post('/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ username: 'uji_purchasing', password: 'correct horse battery' })
      .expect(200);
    const cookies = setCookies(login);
    const sessionCookie = cookies
      .find((value) => value.startsWith('siris_session='))!
      .split(';')[0];
    const csrfCookie = cookies.find((value) => value.startsWith('siris_csrf='))!.split(';')[0];
    const csrf = decodeURIComponent(csrfCookie.slice('siris_csrf='.length));
    await request(app)
      .post('/auth/logout')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', `${sessionCookie}; ${csrfCookie}`)
      .expect(403);
    await request(app)
      .post('/auth/logout')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', `${sessionCookie}; ${csrfCookie}`)
      .set('X-CSRF-Token', csrf)
      .expect(204);
    await request(app).get('/auth/session').set('Cookie', sessionCookie).expect(401);
  });

  it('rejects credentials from an untrusted origin and malformed request fields', async () => {
    await request(app)
      .post('/auth/login')
      .set('Origin', 'https://attacker.invalid')
      .send({ username: 'uji_purchasing', password: 'correct horse battery' })
      .expect(403);
    await request(app)
      .post('/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ username: 'uji_purchasing', password: 'x', role: 'MANAGEMENT' })
      .expect(400);
  });

  it('fails closed when UJI authentication is not explicitly enabled', async () => {
    const disabled = express();
    disabled.use(express.json());
    disabled.use(createAuthRouter({ enabled: false, repository: () => repository }));
    disabled.use(errorHandler);
    await request(disabled)
      .post('/auth/login')
      .send({ username: 'uji_purchasing', password: 'correct horse battery' })
      .expect(503);
  });
});
