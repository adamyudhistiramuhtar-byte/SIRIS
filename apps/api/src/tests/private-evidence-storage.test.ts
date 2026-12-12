import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PrivateEvidenceStorage } from '../modules/evidence/private-evidence-storage.js';

describe('Daftar kunci penyimpanan privat evidence', () => {
  it('hanya mengembalikan berkas berkunci UUID yang sah', async () => {
    const root = await mkdtemp(join(tmpdir(), 'siris-evidence-'));
    const storage = new PrivateEvidenceStorage(root, () => undefined);
    const key = randomUUID();
    await writeFile(join(root, key), 'x');
    await writeFile(join(root, 'not-a-key.txt'), 'x');
    const keys = await storage.listKeys();
    expect(keys).toEqual([key]);
  });
});
