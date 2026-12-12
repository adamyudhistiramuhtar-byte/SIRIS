import { describe, expect, it } from 'vitest';
import { MigrationGuardError, resolveDestructiveMigrationTarget } from './migration-guard.js';

const baseEnv = {
  SIRIS_RUN_DESTRUCTIVE_MIGRATION_TESTS: 'true',
  SIRIS_MIGRATION_TEST_RUN_ID: 'phase10-run-1',
  DATABASE_MIGRATION_URL: 'postgresql://siris_app@127.0.0.1:55432/siris_phase10_test_a1',
};

function expectGuardCode(env: NodeJS.ProcessEnv, code: string): void {
  try {
    resolveDestructiveMigrationTarget(env, { pid: 4242 });
    throw new Error('resolveDestructiveMigrationTarget seharusnya menolak target ini');
  } catch (error) {
    expect(error).toBeInstanceOf(MigrationGuardError);
    expect((error as MigrationGuardError).code).toBe(code);
  }
}

describe('Guard tes migrasi destruktif', () => {
  it('menolak ketika flag opt-in tidak ada meskipun .env tersedia', () => {
    expectGuardCode({
      DATABASE_MIGRATION_URL: baseEnv.DATABASE_MIGRATION_URL,
    }, 'DESTRUCTIVE_TEST_OPT_IN_REQUIRED');
  });

  it('menolak ketika flag opt-in bernilai selain true', () => {
    expectGuardCode({
      ...baseEnv,
      SIRIS_RUN_DESTRUCTIVE_MIGRATION_TESTS: 'false',
    }, 'DESTRUCTIVE_TEST_OPT_IN_REQUIRED');
  });

  it('mewajibkan DATABASE_MIGRATION_URL eksplisit', () => {
    expectGuardCode({
      SIRIS_RUN_DESTRUCTIVE_MIGRATION_TESTS: 'true',
    }, 'DATABASE_MIGRATION_URL_REQUIRED');
  });

  it.each([
    'siris_uji',
    'siris_staging',
    'siris_production',
    'siris_prod_01',
    'siris_shared',
    'siris_actual',
    'postgres',
    'siris',
  ])('menolak database bersama atau dikenal: %s', (database) => {
    expectGuardCode({
      ...baseEnv,
      DATABASE_MIGRATION_URL: `postgresql://u@127.0.0.1:5432/${database}`,
    }, 'UNSAFE_MIGRATION_DATABASE');
  });

  it('menolak target tidak aman tanpa menampilkan kredensial', () => {
    const unsafeUrl = ['postgresql://', 'secret_user:secret_password@', '127.0.0.1:5432/siris_uji'].join('');
    try {
      resolveDestructiveMigrationTarget({
        ...baseEnv,
        DATABASE_MIGRATION_URL: unsafeUrl,
      }, { pid: 4242 });
      throw new Error('resolveDestructiveMigrationTarget seharusnya menolak target ini');
    } catch (error) {
      expect(error).toBeInstanceOf(MigrationGuardError);
      expect((error as MigrationGuardError).code).toBe('UNSAFE_MIGRATION_DATABASE');
      expect((error as Error).message).not.toContain('secret_user');
      expect((error as Error).message).not.toContain('secret_password');
    }
  });

  it('menolak host non-loopback', () => {
    expectGuardCode({
      ...baseEnv,
      DATABASE_MIGRATION_URL: 'postgresql://u@db.internal:5432/siris_test_a1',
    }, 'UNSAFE_MIGRATION_HOST');
  });

  it('menolak URL tanpa port eksplisit', () => {
    expectGuardCode({
      ...baseEnv,
      DATABASE_MIGRATION_URL: 'postgresql://u@localhost/siris_test_a1',
    }, 'MIGRATION_PORT_REQUIRED');
  });

  it('menolak URL malformed dan protokol bukan PostgreSQL', () => {
    expectGuardCode({ ...baseEnv, DATABASE_MIGRATION_URL: 'not-a-url' }, 'INVALID_MIGRATION_URL');
    expectGuardCode({
      ...baseEnv,
      DATABASE_MIGRATION_URL: 'mysql://u@127.0.0.1:3306/siris_test_a1',
    }, 'INVALID_MIGRATION_URL');
  });

  it('menerima target scratch loopback dan mengembalikan metadata tanpa kredensial', () => {
    const target = resolveDestructiveMigrationTarget(baseEnv, { pid: 4242 });
    expect(target).toMatchObject({
      host: '127.0.0.1',
      port: 55432,
      database: 'siris_phase10_test_a1',
    });
    expect(target.url).toBe(baseEnv.DATABASE_MIGRATION_URL);
    expect(target.schemaPrefix).toContain('phase10_run_1');
    expect(target.schemaPrefix).toContain('4242');
    expect(Object.keys(target).sort()).toEqual(['database', 'host', 'port', 'schemaPrefix', 'url'].sort());
  });

  it('memakai prefix schema unik per eksekusi bila run id tidak diberikan', () => {
    const first = resolveDestructiveMigrationTarget({ ...baseEnv, SIRIS_MIGRATION_TEST_RUN_ID: undefined }, { runId: 'run-a', pid: 10 });
    const second = resolveDestructiveMigrationTarget({ ...baseEnv, SIRIS_MIGRATION_TEST_RUN_ID: undefined }, { runId: 'run-b', pid: 10 });
    expect(first.schemaPrefix).not.toBe(second.schemaPrefix);
  });
});
