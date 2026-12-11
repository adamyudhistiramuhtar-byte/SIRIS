import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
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
const proposedDir = fileURLToPath(new URL('../../../database/migrations/proposed/', import.meta.url));

function migrationFiles(): string[] {
  return readdirSync(migrationsDir)
    .filter((name) => /^\d{3}_.+\.sql$/.test(name))
    .sort();
}

function proposedFiles(): string[] {
  return readdirSync(proposedDir)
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

  /**
   * PMD-02 Phase 5: file `proposed/` tidak dieksekusi runner, tetapi tidak boleh
   * memakai ulang nomor yang sudah diterapkan (kasus `proposed/011` vs root `011`).
   * Nomor 012 tetap reservasi PR #71 untuk import-commit idempotency.
   */
  it('tidak memakai ulang nomor migrasi root pada folder proposed', () => {
    const rootPrefixes = new Set(migrationFiles().map((name) => name.slice(0, 3)));
    for (const name of proposedFiles()) {
      expect(rootPrefixes.has(name.slice(0, 3)), `${name} memakai nomor root`).toBe(false);
    }
  });

  it('memakai nomor proposed yang unik dan berada di atas baseline root', () => {
    const rootMax = Math.max(...migrationFiles().map((name) => Number(name.slice(0, 3))));
    const prefixes = proposedFiles().map((name) => Number(name.slice(0, 3)));
    expect(new Set(prefixes).size).toBe(prefixes.length);
    for (const prefix of prefixes) expect(prefix).toBeGreaterThan(rootMax);
  });

  it('memakai LF dan aturan gitattributes agar checksum stabil lintas platform', () => {
    const attributes = readFileSync(
      fileURLToPath(new URL('../../../.gitattributes', import.meta.url)),
      'utf8',
    );
    expect(attributes).toMatch(/^database\/migrations\/\*\*\/\*\.sql\s+text\s+eol=lf$/m);
    for (const name of migrationFiles()) {
      const bytes = readFileSync(join(migrationsDir, name));
      expect(bytes.includes(0x0d), `${name} mengandung CR`).toBe(false);
    }
    for (const name of proposedFiles()) {
      const bytes = readFileSync(join(proposedDir, name));
      expect(bytes.includes(0x0d), `${name} mengandung CR`).toBe(false);
    }
  });
});
