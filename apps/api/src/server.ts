import http from 'node:http';
import { app } from './app.js';
import { env } from './config/env.js';
import { closeDbPool } from './shared/db/pool.js';

const server = http.createServer(app);

server.listen(env.PORT, () => {
  console.log(`[SIRIS API] Server berjalan pada http://localhost:${env.PORT}`);
  console.log(`[SIRIS API] Environment: ${env.NODE_ENV} | Timezone: ${env.APP_TIMEZONE}`);
  console.log(`[SIRIS API] Health endpoint: http://localhost:${env.PORT}/health`);
  console.log(`[SIRIS API] API v1 base: http://localhost:${env.PORT}${env.API_PREFIX}`);
});

let shuttingDown = false;

/** SHD-01/SHD-02: satu jalur shutdown, tanpa callback ganda dan tanpa rejection tak tertangani. */
async function gracefulShutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[SIRIS API] Menerima sinyal ${signal}. Memulai graceful shutdown...`);

  const timeout = setTimeout(() => {
    console.error('[SIRIS API] Batas waktu graceful shutdown terlampaui. Memaksa keluar.');
    process.exit(1);
  }, 10000);
  timeout.unref();

  try {
    await new Promise<void>((resolve) => {
      server.close(() => {
        console.log('[SIRIS API] Server HTTP telah ditutup.');
        resolve();
      });
    });
  } catch {
    console.error('[SIRIS API] Penutupan server HTTP gagal.');
  }

  try {
    await closeDbPool();
    console.log('[SIRIS API] Koneksi database ditutup.');
  } catch {
    console.error('[SIRIS API] Penutupan koneksi database gagal.');
  }

  clearTimeout(timeout);
  process.exit(0);
}

process.on('SIGTERM', () => { void gracefulShutdown('SIGTERM'); });
process.on('SIGINT', () => { void gracefulShutdown('SIGINT'); });
