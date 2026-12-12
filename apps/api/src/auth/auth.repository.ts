import type { Pool } from 'pg';
import type { UserRole } from '@siris/contracts';
import type { AuthRepository, AuthSessionRecord } from './auth.types.js';

export class PostgresAuthRepository implements AuthRepository {
  constructor(private readonly pool: Pool) {}

  async findActiveUser(username: string) {
    const result = await this.pool.query<{
      id: string;
      username: string;
      password_hash: string;
      full_name: string;
      role: UserRole;
    }>(
      'SELECT id, username, password_hash, full_name, role FROM users WHERE username = $1 AND is_active = TRUE',
      [username],
    );
    const user = result.rows[0];
    return user
      ? {
          id: user.id,
          username: user.username,
          passwordHash: user.password_hash,
          displayName: user.full_name,
          role: user.role,
        }
      : null;
  }

  async createSession(input: {
    userId: string;
    tokenHash: string;
    csrfHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.pool.query(
      'INSERT INTO auth_sessions (user_id, token_hash, csrf_hash, expires_at) VALUES ($1, $2, $3, $4)',
      [input.userId, input.tokenHash, input.csrfHash, input.expiresAt],
    );
  }

  async findSession(tokenHash: string): Promise<AuthSessionRecord | null> {
    const result = await this.pool.query<{
      session_id: string;
      user_id: string;
      username: string;
      full_name: string;
      role: UserRole;
      csrf_hash: string;
      expires_at: Date;
      warehouses: AuthSessionRecord['actor']['warehouses'];
    }>(
      `SELECT s.id AS session_id, u.id AS user_id, u.username, u.full_name, u.role,
        s.csrf_hash, s.expires_at,
        COALESCE(json_agg(json_build_object('id', w.id, 'code', w.code, 'name', w.name))
          FILTER (WHERE w.id IS NOT NULL), '[]'::json) AS warehouses
      FROM auth_sessions s
      JOIN users u ON u.id = s.user_id AND u.is_active = TRUE
      LEFT JOIN user_warehouses uw ON uw.user_id = u.id
      LEFT JOIN warehouses w ON w.id = uw.warehouse_id AND w.is_active = TRUE
      WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > CURRENT_TIMESTAMP
      GROUP BY s.id, u.id`,
      [tokenHash],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      sessionId: row.session_id,
      actor: {
        accountId: row.user_id,
        username: row.username,
        displayName: row.full_name,
        role: row.role,
        warehouses: row.warehouses,
      },
      csrfHash: row.csrf_hash,
      expiresAt: row.expires_at,
    };
  }

  async touchSession(sessionId: string): Promise<void> {
    await this.pool.query(
      'UPDATE auth_sessions SET last_seen_at = CURRENT_TIMESTAMP WHERE id = $1 AND revoked_at IS NULL',
      [sessionId],
    );
  }

  async revokeSession(tokenHash: string): Promise<void> {
    await this.pool.query(
      'UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE token_hash = $1 AND revoked_at IS NULL',
      [tokenHash],
    );
  }
}
