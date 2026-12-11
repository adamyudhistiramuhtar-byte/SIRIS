/**
 * Guard bersama untuk tes integrasi yang membuka koneksi PostgreSQL (perintah PM Adam
 * 11 Des butir 4). Modul ini murni: tidak membuka koneksi dan tidak memuat `.env`.
 *
 * Aturan:
 * - Opt-in eksplisit: `SIRIS_ALLOW_DESTRUCTIVE_DB_TESTS=true` di environment proses.
 *   Tanpa flag, suite dilewati SEBELUM Client/Pool dibuat.
 * - Target hanya dari URL eksplisit di environment proses (`DATABASE_MIGRATION_URL`,
 *   `DATABASE_URL`). Kedua URL wajib ada, wajib lolos validasi, dan wajib menunjuk ke
 *   host, port, dan database yang sama.
 * - Host loopback (127.0.0.1, localhost, ::1); port eksplisit dan bukan 55432 (port
 *   `siris-pg-uji`); nama database cocok `^siris_disposable_[a-z0-9_]+$`, bukan `siris_uji`,
 *   dan tidak mengandung `staging`/`prod`; tanpa query string atau fragment (mencegah
 *   `?host=` mengalihkan target).
 *
 * Pesan error tidak pernah memuat URL, username, atau password.
 */
export const DB_TEST_OPT_IN_FLAG = 'SIRIS_ALLOW_DESTRUCTIVE_DB_TESTS';
export const DISPOSABLE_DB_NAME_PATTERN = /^siris_disposable_[a-z0-9_]+$/;
export const FORBIDDEN_DB_PORT = '55432';

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);
const FORBIDDEN_NAME_PARTS = ['staging', 'prod'] as const;

export type DbTestRole = 'siris_migrator' | 'siris_app';

export class DbTestTargetError extends Error {
  constructor(reason: string) {
    // Prefiks `BLOCKED:` sama dengan guard UJI lama, sehingga `createUjiDatabase` meneruskannya apa adanya.
    super(`BLOCKED: target database tes ditolak: ${reason}`);
    this.name = 'DbTestTargetError';
  }
}

export interface DisposableDbTarget {
  host: string;
  port: string;
  database: string;
}

/** Validasi satu URL. Mengembalikan URL apa adanya bila lolos; melempar tanpa membocorkan isinya. */
export function assertDisposableDbUrl(value: string | undefined, role?: DbTestRole): string {
  return parseDisposableDbUrl(value, role).url;
}

export function parseDisposableDbUrl(value: string | undefined, role?: DbTestRole): { url: string; target: DisposableDbTarget } {
  if (typeof value !== 'string' || value.trim() === '') throw new DbTestTargetError('URL database tidak diberikan di environment proses.');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new DbTestTargetError('URL database tidak dapat diurai.');
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') throw new DbTestTargetError('protokol harus postgres/postgresql.');
  if (url.search !== '' || url.hash !== '') throw new DbTestTargetError('URL tidak boleh memuat query string atau fragment.');
  if (!LOOPBACK_HOSTS.has(url.hostname)) throw new DbTestTargetError('host harus loopback (127.0.0.1, localhost, ::1).');
  if (url.port === '') throw new DbTestTargetError('port harus ditulis eksplisit.');
  if (url.port === FORBIDDEN_DB_PORT) throw new DbTestTargetError(`port ${FORBIDDEN_DB_PORT} (siris-pg-uji) dilarang.`);
  let database: string;
  try {
    database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  } catch {
    throw new DbTestTargetError('nama database tidak sah.');
  }
  if (database === 'siris_uji') throw new DbTestTargetError('database siris_uji dilarang.');
  if (FORBIDDEN_NAME_PARTS.some((part) => database.toLowerCase().includes(part))) {
    throw new DbTestTargetError('nama database tidak boleh mengandung staging/prod.');
  }
  if (!DISPOSABLE_DB_NAME_PATTERN.test(database)) throw new DbTestTargetError('nama database harus cocok ^siris_disposable_[a-z0-9_]+$.');
  if (role !== undefined && decodeURIComponent(url.username) !== role) throw new DbTestTargetError(`role koneksi harus ${role}.`);
  return { url: value, target: { host: url.hostname, port: url.port, database } };
}

export type DbTestGate =
  | { enabled: false; reason: string }
  | { enabled: true; migrationUrl: string; runtimeUrl: string; target: DisposableDbTarget };

/**
 * Keputusan gerbang untuk satu file tes. Tanpa flag → `enabled: false` (lewati sebelum koneksi).
 * Dengan flag tetapi target tidak sah → melempar DbTestTargetError saat koleksi tes, tanpa koneksi.
 */
export function resolveDbTestGate(env: Readonly<Record<string, string | undefined>> = process.env): DbTestGate {
  if (env[DB_TEST_OPT_IN_FLAG] !== 'true') {
    return { enabled: false, reason: `${DB_TEST_OPT_IN_FLAG}=true tidak diset; tes database dilewati sebelum koneksi dibuat` };
  }
  const migration = parseDisposableDbUrl(env.DATABASE_MIGRATION_URL, 'siris_migrator');
  const runtime = parseDisposableDbUrl(env.DATABASE_URL, 'siris_app');
  const same = migration.target.host === runtime.target.host && migration.target.port === runtime.target.port &&
    migration.target.database === runtime.target.database;
  if (!same) throw new DbTestTargetError('DATABASE_MIGRATION_URL dan DATABASE_URL harus menunjuk host, port, dan database yang sama.');
  return { enabled: true, migrationUrl: migration.url, runtimeUrl: runtime.url, target: migration.target };
}

/** Judul suite yang menampilkan alasan skip agar terlihat di laporan vitest. */
export function dbSuiteTitle(title: string, gate: DbTestGate): string {
  return gate.enabled ? title : `${title} [DILEWATI: ${gate.reason}]`;
}
