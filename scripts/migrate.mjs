import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const connectionString = process.env.DATABASE_MIGRATION_URL;
if (!connectionString) throw new Error('DATABASE_MIGRATION_URL wajib diisi untuk menjalankan DDL.');
const pool = new pg.Pool({ connectionString, max: 1 });
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
try {
  await pool.query(`CREATE TABLE IF NOT EXISTS siris_schema_migrations (
    filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await pool.query('ALTER TABLE siris_schema_migrations ADD COLUMN IF NOT EXISTS content_hash TEXT');
  const directory = join(root, 'database/migrations');
  const files = (await readdir(directory)).filter((name) => /^\d{3}_.+\.sql$/.test(name)).sort();
  for (const filename of files) {
    const sql = await readFile(join(directory, filename), 'utf8');
    const contentHash = createHash('sha256').update(sql).digest('hex');
    const exists = await pool.query(
      'SELECT content_hash FROM siris_schema_migrations WHERE filename = $1', [filename],
    );
    if (exists.rowCount) {
      const recorded = exists.rows[0]?.content_hash;
      if (recorded && recorded !== contentHash) {
        throw new Error(
          `Migration content drift detected (${filename}); recorded=${recorded} actual=${contentHash}.`,
        );
      }
      if (!recorded) {
        await pool.query(
          'UPDATE siris_schema_migrations SET content_hash = $2 WHERE filename = $1',
          [filename, contentHash],
        );
        console.log(`HASH BACKFILL ${filename}`);
      }
      continue;
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT pg_advisory_xact_lock(hashtext('siris-schema-migrations'))");
      const recheck = await client.query(
        'SELECT content_hash FROM siris_schema_migrations WHERE filename = $1',
        [filename],
      );
      if (!recheck.rowCount) {
        await client.query(sql);
        await client.query(
          'INSERT INTO siris_schema_migrations(filename, content_hash) VALUES ($1, $2)',
          [filename, contentHash],
        );
        console.log(`APPLIED ${filename}`);
      } else console.log(`SKIP ${filename} (applied concurrently)`);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw new Error(`Migration failed (${filename}); transaction rolled back.`, { cause: error });
    } finally {
      client.release();
    }
  }
} finally {
  await pool.end();
}
