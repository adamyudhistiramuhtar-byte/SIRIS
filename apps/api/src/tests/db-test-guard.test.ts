/**
 * Unit test murni untuk guard tes integrasi database. Tidak membuka koneksi apa pun:
 * modul `pg` tidak diimpor dan URL contoh hanya diurai.
 */
import { describe, expect, it } from 'vitest';
import {
  DB_TEST_OPT_IN_FLAG,
  DbTestTargetError,
  assertDisposableDbUrl,
  dbSuiteTitle,
  resolveDbTestGate,
} from './support/db-test-guard.js';

const SECRET = 'rahasia-UJI-tidak-boleh-bocor';
const url = (overrides: { user?: string; host?: string; port?: string; db?: string; suffix?: string } = {}) => {
  const { user = 'siris_migrator', host = '127.0.0.1', port = '61234', db = 'siris_disposable_srs52_a1', suffix = '' } = overrides;
  return `postgresql://${user}:${SECRET}@${host}${port === '' ? '' : `:${port}`}/${db}${suffix}`;
};
/** `flag: null` = variabel flag tidak ada di environment. */
const env = (migration: string | undefined, runtime: string | undefined, flag: string | null = 'true') => ({
  [DB_TEST_OPT_IN_FLAG]: flag ?? undefined,
  DATABASE_MIGRATION_URL: migration,
  DATABASE_URL: runtime,
});
const blocked = (fn: () => unknown): string => {
  try { fn(); } catch (error) {
    expect(error).toBeInstanceOf(DbTestTargetError);
    const message = (error as Error).message;
    expect(message.startsWith('BLOCKED: ')).toBe(true);
    expect(message).not.toContain(SECRET);
    expect(message).not.toContain('postgresql://');
    return message;
  }
  return 'NONE';
};

describe('guard tes integrasi database: opt-in', () => {
  it.each([null, '', 'false', 'TRUE', '1', 'yes'])('flag %j → dilewati sebelum koneksi, dengan alasan jelas', (flag) => {
    const gate = resolveDbTestGate(env(url(), url({ user: 'siris_app' }), flag));
    expect(gate.enabled).toBe(false);
    if (!gate.enabled) expect(gate.reason).toContain(`${DB_TEST_OPT_IN_FLAG}=true`);
    expect(dbSuiteTitle('Suite', gate)).toContain('[DILEWATI:');
  });

  it('tanpa flag, URL tidak sah pun tidak divalidasi dan tidak melempar (tidak ada efek)', () => {
    expect(resolveDbTestGate(env('postgresql://x@db.prod.internal:5432/siris_uji', undefined, null)).enabled).toBe(false);
  });

  it('flag ada tetapi URL tidak diberikan → ditolak', () => {
    expect(blocked(() => resolveDbTestGate(env(undefined, undefined)))).toContain('tidak diberikan');
    expect(blocked(() => resolveDbTestGate(env(url(), undefined)))).toContain('tidak diberikan');
  });
});

describe('guard tes integrasi database: validasi target', () => {
  it.each([
    ['host bukan loopback', url({ host: 'db.example.com' }), 'loopback'],
    ['host IP LAN', url({ host: '10.0.0.5' }), 'loopback'],
    ['port 55432 (siris-pg-uji)', url({ port: '55432' }), '55432'],
    ['port tidak eksplisit', url({ port: '' }), 'eksplisit'],
    ['nama siris_uji', url({ db: 'siris_uji' }), 'siris_uji'],
    ['nama tidak disposable', url({ db: 'siris' }), 'siris_disposable_'],
    ['nama disposable tetapi mengandung staging', url({ db: 'siris_disposable_staging' }), 'staging/prod'],
    ['nama disposable tetapi mengandung prod', url({ db: 'siris_disposable_prod_copy' }), 'staging/prod'],
    ['huruf besar', url({ db: 'siris_disposable_ABC' }), 'siris_disposable_'],
    ['query string ?host=', url({ suffix: '?host=10.0.0.5' }), 'query string'],
    ['fragment', url({ suffix: '#x' }), 'query string'],
    ['role salah', url({ user: 'postgres' }), 'siris_migrator'],
  ])('%s → ditolak tanpa membocorkan URL', (_label, value, expected) => {
    expect(blocked(() => assertDisposableDbUrl(value, 'siris_migrator'))).toContain(expected);
  });

  it('protokol selain postgres ditolak', () => {
    expect(blocked(() => assertDisposableDbUrl('mysql://siris_migrator@127.0.0.1:61234/siris_disposable_a'))).toContain('protokol');
  });

  it.each(['127.0.0.1', 'localhost', '[::1]'])('host loopback %s + port acak + nama disposable → diterima', (host) => {
    expect(assertDisposableDbUrl(url({ host }), 'siris_migrator')).toBe(url({ host }));
  });

  it('nama valid: gerbang aktif dengan URL apa adanya dan target yang sama', () => {
    const migration = url();
    const runtime = url({ user: 'siris_app' });
    const gate = resolveDbTestGate(env(migration, runtime));
    expect(gate).toEqual({
      enabled: true, migrationUrl: migration, runtimeUrl: runtime,
      target: { host: '127.0.0.1', port: '61234', database: 'siris_disposable_srs52_a1' },
    });
    expect(dbSuiteTitle('Suite', gate)).toBe('Suite');
  });

  it('migration dan runtime menunjuk database berbeda → ditolak', () => {
    expect(blocked(() => resolveDbTestGate(env(url(), url({ user: 'siris_app', db: 'siris_disposable_lain' }))))).toContain('sama');
  });

  it('runtime URL memakai role migrator → ditolak', () => {
    expect(blocked(() => resolveDbTestGate(env(url(), url())))).toContain('siris_app');
  });
});
