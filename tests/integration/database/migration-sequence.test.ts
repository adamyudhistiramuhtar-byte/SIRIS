import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Penjaga urutan migrasi forward-only (SRS-44/SRS-52).
 *
 * Collision lintas branch (PR #71 memakai 004–008 dengan nama/skema berbeda)
 * tidak dapat diselesaikan tanpa keputusan Product Manager. Penjaga ini
 * memastikan branch kerja ini sendiri tidak pernah memiliki nomor ganda atau
 * celah yang membuat urutan tidak deterministik. Tidak menjalankan PostgreSQL,
 * sehingga tidak diklaim sebagai verifikasi database.
 */
const migrationsDir = fileURLToPath(new URL('../../../database/migrations/', import.meta.url));

function migrationFiles(): string[] {
  return readdirSync(migrationsDir)
    .filter((name) => /^\d{3}_.+\.sql$/.test(name))
    .sort();
}

describe('Urutan file migrasi database', () => {
  it('memakai prefiks 3 digit yang unik', () => {
    const prefixes = migrationFiles().map((name) => name.slice(0, 3));
    expect(new Set(prefixes).size).toBe(prefixes.length);
  });

  it('berurutan mulai 001 tanpa celah pada branch ini', () => {
    const prefixes = migrationFiles().map((name) => Number(name.slice(0, 3)));
    expect(prefixes).toEqual(prefixes.map((_prefix, index) => index + 1));
  });
});
