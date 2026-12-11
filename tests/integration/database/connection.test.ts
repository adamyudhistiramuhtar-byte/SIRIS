import { describe, it, expect } from 'vitest';
import { dbSuiteTitle, resolveDbTestGate } from '../../../apps/api/src/tests/support/db-test-guard.js';

/**
 * Guard bersama (PM 11 Des butir 4). `shared/db/pool.ts` memuat `config/env.ts`, yang memanggil
 * dotenv `config()`. Karena itu modul tersebut diimpor dinamis HANYA setelah gerbang lolos:
 * tanpa opt-in, `.env` tidak dibaca dan tidak ada Pool yang dibuat. Dengan opt-in, URL proses
 * sudah divalidasi dan dotenv tidak menimpa variabel yang sudah ada; kesamaan URL dicek ulang.
 */
const dbGate = resolveDbTestGate();

describe.skipIf(!dbGate.enabled)(dbSuiteTitle('Database Connection Integration Test', dbGate), () => {
  it('Harus menangani ketiadaan koneksi database secara aman tanpa crash', async () => {
    if (!dbGate.enabled) throw new Error('UNREACHABLE');
    const { env } = await import('../../../apps/api/src/config/env.js');
    if (env.DATABASE_URL !== dbGate.runtimeUrl) throw new Error('BLOCKED: DATABASE_URL efektif berbeda dari URL proses yang divalidasi.');
    const { checkDatabaseConnection, closeDbPool } = await import('../../../apps/api/src/shared/db/pool.js');
    try {
      const result = await checkDatabaseConnection();

      expect(result).toHaveProperty('connected');

      if (result.connected) {
        // Jika instance PostgreSQL disposable aktif
        expect(typeof result.latency_ms).toBe('number');
        console.log(`[DB Test] PostgreSQL terhubung dengan latensi ${result.latency_ms}ms`);
      } else {
        // Jika PostgreSQL belum aktif
        expect(typeof result.error).toBe('string');
        console.log(`[DB Test - NOT RUN/BLOCKED] PostgreSQL belum aktif: ${result.error}`);
      }
    } finally {
      await closeDbPool();
    }
  });
});
