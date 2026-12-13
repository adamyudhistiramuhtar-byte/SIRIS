/**
 * SRS-70: verifikasi keamanan sesi, CSRF, evidence, dan otorisasi pada route evidence.
 *
 * Tes ini memakai middleware autentikasi dan CSRF asli (createRequireAuth, createRequireCsrf)
 * dengan repository sesi palsu, router evidence asli, penyimpanan privat asli di folder
 * sementara, dan fake pool lokal untuk query metadata. Tes ini membuktikan perilaku route
 * terhadap fake, bukan terhadap PostgreSQL; bukti sesi nyata ada di
 * tests/integration/srs70-security.postgres.test.ts.
 *
 * Tes yang sudah ada dan tidak digandakan: auth.routes.test.ts, auth.service.test.ts,
 * auth.middleware.test.ts (sesi, CSRF logout, role matrix), evidence-policy.test.ts,
 * evidence-structure.test.ts, prepare-private-evidence.test.ts (kebijakan dan struktur file).
 */
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express, { type Application } from 'express';
import sharp from 'sharp';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { UserRole } from '@siris/contracts';
import { createRequireAuth, createRequireCsrf } from '../auth/auth.middleware.js';
import { sha256 } from '../auth/auth.service.js';
import type { AuthRepository, AuthSessionRecord } from '../auth/auth.types.js';
import { correlationIdMiddleware } from '../middleware/correlation-id.js';
import { errorHandler } from '../middleware/error-handler.js';
import { createEvidenceRouter } from '../modules/evidence/evidence.routes.js';
import { PrivateEvidenceStorage } from '../modules/evidence/private-evidence-storage.js';

const ORIGIN = 'http://localhost:5173';
const WAREHOUSE_A = '00000000-0000-4000-8000-0000000000a1';
const WAREHOUSE_B = '00000000-0000-4000-8000-0000000000b1';
const LINE_A = '60000000-0000-4000-8000-0000000000a1';
const LINE_B = '60000000-0000-4000-8000-0000000000b1';
const LINE_ACTUAL = '60000000-0000-4000-8000-0000000000ac';
const LINE_MISSING = '60000000-0000-4000-8000-0000000000ff';
const UUID_KEY = () => crypto.randomUUID();

interface SessionSpec { token: string; csrf: string; role: UserRole; warehouses: string[]; expired?: boolean }

class SessionRepository implements AuthRepository {
  sessions = new Map<string, AuthSessionRecord>();
  revoked = new Set<string>();
  add(spec: SessionSpec): void {
    this.sessions.set(sha256(spec.token), {
      sessionId: `s-${spec.token}`,
      csrfHash: sha256(spec.csrf),
      expiresAt: new Date(Date.now() + (spec.expired ? -1000 : 3_600_000)),
      actor: {
        accountId: `10000000-0000-4000-8000-${spec.token.padStart(12, '0').slice(-12)}`,
        username: `uji_${spec.token}`,
        displayName: spec.token,
        role: spec.role,
        warehouses: spec.warehouses.map((id) => ({ id, code: id.slice(-4), name: id })),
      },
    });
  }
  async findActiveUser() { return null; }
  async createSession() { /* tidak dipakai */ }
  async findSession(tokenHash: string) {
    return this.revoked.has(tokenHash) ? null : this.sessions.get(tokenHash) ?? null;
  }
  async touchSession() { /* tidak dipakai */ }
  async revokeSession(tokenHash: string) { this.revoked.add(tokenHash); }
}

interface EvidenceRow {
  id: string; stock_line_id: string; file_name: string; media_type: string; size_bytes: string;
  file_hash: string; private_storage_key: string; warehouse_id: string; mode: string;
}
interface AuditRow { action: string; outcome: string; context_safe: Record<string, unknown> }

/** Fake pool lokal: hanya mengenali query route evidence. Delta transaksi dibuang saat ROLLBACK. */
class FakeEvidenceDb {
  lines = new Map<string, { id: string; snapshot_id: string; warehouse_id: string; mode: 'UJI' | 'ACTUAL' }>();
  evidence: EvidenceRow[] = [];
  keys: { actor: string; key: string; status: string; payload: Record<string, unknown> | null }[] = [];
  audit: AuditRow[] = [];
  private counter = 0;

  pool() {
    return {
      connect: async () => this.client(),
      query: async (sql: string, params: unknown[] = []) => {
        if (sql.includes('FROM evidence e')) {
          const allowed = params[1] as string[];
          const row = this.evidence.find((item) => item.id === params[0] && item.mode === 'UJI' && allowed.includes(item.warehouse_id));
          return { rows: row ? [row] : [] };
        }
        throw new Error(`Query pool tidak dikenal fake: ${sql}`);
      },
    };
  }

  private client() {
    let tx: { evidence: EvidenceRow[]; keys: FakeEvidenceDb['keys']; audit: AuditRow[] } | null = null;
    return {
      release: () => undefined,
      query: async (sql: string, params: unknown[] = []) => {
        const text = sql.trim();
        if (text === 'BEGIN') { tx = { evidence: [], keys: [], audit: [] }; return { rows: [] }; }
        if (text === 'COMMIT') {
          if (tx) { this.evidence.push(...tx.evidence); this.keys.push(...tx.keys); this.audit.push(...tx.audit); }
          tx = null;
          return { rows: [] };
        }
        if (text === 'ROLLBACK') { tx = null; return { rows: [] }; }
        if (!tx) throw new Error('Fake hanya menerima query di dalam transaksi.');
        if (text.includes('pg_advisory_xact_lock')) return { rows: [] };
        if (text.includes('FROM idempotency_records')) {
          const row = [...this.keys, ...tx.keys].find((item) => item.actor === params[0] && item.key === params[1]);
          return { rows: row ? [{ status: row.status, response_payload: row.payload }] : [] };
        }
        if (text.includes('INSERT INTO idempotency_records')) {
          tx.keys.push({ key: String(params[0]), actor: String(params[1]), status: 'IN_PROGRESS', payload: null });
          return { rows: [] };
        }
        if (text.includes('UPDATE idempotency_records')) {
          const row = tx.keys.find((item) => item.actor === params[0] && item.key === params[1]);
          if (row) { row.status = 'COMPLETED'; row.payload = JSON.parse(String(params[2])) as Record<string, unknown>; }
          return { rows: [] };
        }
        if (text.includes('FROM stock_lines')) {
          const line = this.lines.get(String(params[0]));
          return { rows: line ? [line] : [] };
        }
        if (text.includes('INSERT INTO evidence')) {
          this.counter += 1;
          const line = this.lines.get(String(params[0]));
          const row: EvidenceRow = {
            id: `70000000-0000-4000-8000-${String(this.counter).padStart(12, '0')}`,
            stock_line_id: String(params[0]), file_name: String(params[1]), media_type: String(params[2]),
            size_bytes: String(params[3]), file_hash: String(params[4]), private_storage_key: String(params[5]),
            warehouse_id: line?.warehouse_id ?? '', mode: line?.mode ?? '',
          };
          tx.evidence.push(row);
          return { rows: [row] };
        }
        if (text.includes('INSERT INTO audit_events')) {
          tx.audit.push({ action: String(params[4]), outcome: String(params[5]), context_safe: JSON.parse(String(params[8])) as Record<string, unknown> });
          return { rows: [] };
        }
        throw new Error(`Query client tidak dikenal fake: ${text}`);
      },
    };
  }
}

const roots: string[] = [];
let db: FakeEvidenceDb;
let sessions: SessionRepository;
let storageRoot: string;
let app: Application;
let png: Buffer;

const SESSIONS: Record<string, SessionSpec> = {
  warehouseA: { token: 'whA', csrf: 'csrf-whA', role: 'WAREHOUSE', warehouses: [WAREHOUSE_A] },
  warehouseB: { token: 'whB', csrf: 'csrf-whB', role: 'WAREHOUSE', warehouses: [WAREHOUSE_B] },
  management: { token: 'mgmt', csrf: 'csrf-mgmt', role: 'MANAGEMENT', warehouses: [WAREHOUSE_A] },
  purchasing: { token: 'purch', csrf: 'csrf-purch', role: 'PURCHASING', warehouses: [WAREHOUSE_A] },
  expired: { token: 'old', csrf: 'csrf-old', role: 'WAREHOUSE', warehouses: [WAREHOUSE_A], expired: true },
};

const cookieFor = (spec: SessionSpec) => `siris_session=${spec.token}; siris_csrf=${spec.csrf}`;
const mutationHeaders = (spec: SessionSpec) => ({ Cookie: cookieFor(spec), 'X-CSRF-Token': spec.csrf, Origin: ORIGIN });

function upload(spec: SessionSpec, options: { line?: string; bytes?: Buffer; contentType?: string; headers?: Record<string, string> } = {}) {
  return request(app).post('/api/v1/evidence')
    .set(options.headers ?? mutationHeaders(spec))
    .set('Idempotency-Key', UUID_KEY())
    .field('stock_line_id', options.line ?? LINE_A)
    .attach('file', options.bytes ?? png, { filename: 'UJI-bukti.png', contentType: options.contentType ?? 'image/png' });
}

async function storedFiles(): Promise<string[]> {
  return (await readdir(storageRoot)).filter((name) => !name.startsWith('.'));
}

beforeEach(async () => {
  storageRoot = await mkdtemp(join(tmpdir(), 'siris-srs70-'));
  roots.push(storageRoot);
  db = new FakeEvidenceDb();
  db.lines.set(LINE_A, { id: LINE_A, snapshot_id: 'snap-a', warehouse_id: WAREHOUSE_A, mode: 'UJI' });
  db.lines.set(LINE_B, { id: LINE_B, snapshot_id: 'snap-b', warehouse_id: WAREHOUSE_B, mode: 'UJI' });
  db.lines.set(LINE_ACTUAL, { id: LINE_ACTUAL, snapshot_id: 'snap-act', warehouse_id: WAREHOUSE_A, mode: 'ACTUAL' });
  sessions = new SessionRepository();
  for (const spec of Object.values(SESSIONS)) sessions.add(spec);
  png = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#335577' } }).png().toBuffer();
  const storage = new PrivateEvidenceStorage(storageRoot, () => undefined);
  app = express();
  app.use(correlationIdMiddleware);
  app.use(express.json());
  app.use('/api/v1', createEvidenceRouter({
    getPool: () => db.pool() as never,
    storage,
    authenticate: createRequireAuth(sessions, true),
    csrf: createRequireCsrf(sessions),
  }));
  app.use(errorHandler);
});

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

async function seedEvidence(): Promise<{ id: string; key: string; hash: string }> {
  const created = await upload(SESSIONS.warehouseA);
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const row = db.evidence[0];
  return { id: created.body.data.evidence_id as string, key: row.private_storage_key, hash: row.file_hash };
}

describe('SRS-70 AC-a: Management tidak memperoleh raw, content, atau storage key evidence', () => {
  it('Management ditolak 403 pada unggah, metadata, dan content tanpa storage key atau isi file di respons', async () => {
    const seeded = await seedEvidence();
    const uploadDenied = await upload(SESSIONS.management);
    const meta = await request(app).get(`/api/v1/evidence/${seeded.id}`).set('Cookie', cookieFor(SESSIONS.management));
    const content = await request(app).get(`/api/v1/evidence/${seeded.id}/content`).set('Cookie', cookieFor(SESSIONS.management));

    for (const response of [uploadDenied, meta, content]) {
      expect(response.status).toBe(403);
      const text = JSON.stringify(response.body ?? null) + String(response.text ?? '');
      expect(text).not.toContain(seeded.key);
      expect(text).not.toContain(seeded.hash);
      expect(response.headers['content-type']).toMatch(/application\/json/);
    }
    expect(db.evidence).toHaveLength(1);
    expect(await storedFiles()).toHaveLength(1);
  });

  it('metadata untuk pemilik scope hanya memuat field aman, tanpa storage key dan hash', async () => {
    const seeded = await seedEvidence();

    const meta = await request(app).get(`/api/v1/evidence/${seeded.id}`).set('Cookie', cookieFor(SESSIONS.warehouseA));

    expect(meta.status).toBe(200);
    expect(Object.keys(meta.body.data).sort()).toEqual(['evidence_id', 'file_name', 'media_type', 'size_bytes', 'stock_line_id']);
    expect(JSON.stringify(meta.body)).not.toContain(seeded.key);
  });

  it('content untuk pemilik scope dikirim sebagai lampiran privat tanpa cache', async () => {
    const seeded = await seedEvidence();

    const content = await request(app).get(`/api/v1/evidence/${seeded.id}/content`).set('Cookie', cookieFor(SESSIONS.warehouseA));

    expect(content.status).toBe(200);
    expect(content.headers['cache-control']).toBe('private, no-store');
    expect(content.headers['content-disposition']).toMatch(/^attachment;/);
    expect(Buffer.compare(content.body as Buffer, png)).toBe(0);
  });
});

describe('SRS-70 AC-b: file evidence tidak sah ditolak tanpa sisa', () => {
  it.each([
    ['tipe file tidak diizinkan', { contentType: 'text/plain', bytes: Buffer.from('bukan bukti') }, 422, 'INVALID_FILE'],
    ['ukuran melebihi 5 MiB', { bytes: Buffer.alloc(5_242_881, 1) }, 413, 'UPLOAD_LIMIT_EXCEEDED'],
    ['stock_line_id bukan UUID', { line: 'bukan-uuid' }, 400, 'INVALID_EVIDENCE_TARGET'],
    ['target tidak ditemukan', { line: LINE_MISSING }, 404, 'NOT_FOUND'],
  ])('%s ditolak tanpa baris evidence, tanpa key, dan tanpa file tersimpan', async (_label, options, status, code) => {
    const response = await upload(SESSIONS.warehouseA, options);

    expect(response.status, JSON.stringify(response.body)).toBe(status);
    expect(response.body.error.code).toBe(code);
    expect(db.evidence).toHaveLength(0);
    expect(db.keys).toHaveLength(0);
    expect(await storedFiles()).toEqual([]);
  });

  it('signature tidak sesuai tipe yang dideklarasikan tidak disimpan dan tidak meninggalkan file', async () => {
    const pdfBytes = Buffer.from('%PDF-1.4\n%uji\n');

    const response = await upload(SESSIONS.warehouseA, { bytes: pdfBytes, contentType: 'image/png' });

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(db.evidence).toHaveLength(0);
    expect(db.keys).toHaveLength(0);
    expect(await storedFiles()).toEqual([]);
  });

  // TEMUAN SRS70-01 (diperbaiki): isi file yang tidak cocok dengan tipenya dijawab 422 INVALID_FILE,
  // kode yang sama dengan penolakan tipe file di route ini, dan tetap tanpa sisa data atau file.
  it('signature tidak sesuai ditolak 422 INVALID_FILE, bukan 500', async () => {
    const response = await upload(SESSIONS.warehouseA, { bytes: Buffer.from('%PDF-1.4\n%uji\n'), contentType: 'image/png' });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('INVALID_FILE');
    expect(db.evidence).toHaveLength(0);
    expect(db.keys).toHaveLength(0);
    expect(await storedFiles()).toEqual([]);
    expect(db.audit).toEqual([
      { action: 'evidence.create', outcome: 'FAILURE', context_safe: { stock_line_id: LINE_A } },
    ]);
  });
});

describe('SRS-70 AC-c: akses tanpa sesi atau dengan sesi tidak sah ditolak', () => {
  it.each([
    ['tanpa cookie sesi', ''],
    ['token sesi tidak dikenal', 'siris_session=tidak-dikenal; siris_csrf=x'],
    ['sesi kedaluwarsa', cookieFor(SESSIONS.expired)],
  ])('%s: metadata, content, dan unggah ditolak 401 tanpa efek', async (_label, cookie) => {
    const seeded = await seedEvidence();
    const meta = await request(app).get(`/api/v1/evidence/${seeded.id}`).set('Cookie', cookie);
    const content = await request(app).get(`/api/v1/evidence/${seeded.id}/content`).set('Cookie', cookie);
    const created = await upload(SESSIONS.warehouseA, { headers: { Cookie: cookie, 'X-CSRF-Token': 'x', Origin: ORIGIN } });

    expect([meta.status, content.status, created.status]).toEqual([401, 401, 401]);
    expect(JSON.stringify([meta.body, content.body, created.body])).not.toContain(seeded.key);
    expect(db.evidence).toHaveLength(1);
    expect(await storedFiles()).toHaveLength(1);
  });

  it('sesi yang sudah dicabut (logout) ditolak 401', async () => {
    const seeded = await seedEvidence();
    await sessions.revokeSession(sha256(SESSIONS.warehouseA.token));

    const meta = await request(app).get(`/api/v1/evidence/${seeded.id}`).set('Cookie', cookieFor(SESSIONS.warehouseA));

    expect(meta.status).toBe(401);
  });
});

describe('SRS-70 AC-d: unggah tanpa token CSRF yang benar ditolak', () => {
  it.each([
    ['tanpa header CSRF', (spec: SessionSpec) => ({ Cookie: cookieFor(spec), Origin: ORIGIN })],
    ['header CSRF berbeda dari cookie', (spec: SessionSpec) => ({ Cookie: cookieFor(spec), 'X-CSRF-Token': 'palsu', Origin: ORIGIN })],
    ['token CSRF milik sesi lain', (spec: SessionSpec) => ({
      Cookie: `siris_session=${spec.token}; siris_csrf=${SESSIONS.warehouseB.csrf}`,
      'X-CSRF-Token': SESSIONS.warehouseB.csrf, Origin: ORIGIN,
    })],
    ['origin tidak dipercaya', (spec: SessionSpec) => ({ ...mutationHeaders(spec), Origin: 'https://contoh-penyerang.invalid' })],
  ])('%s: 403 tanpa baris evidence dan tanpa file tersimpan', async (_label, headers) => {
    const response = await upload(SESSIONS.warehouseA, { headers: headers(SESSIONS.warehouseA) });

    expect(response.status).toBe(403);
    expect(db.evidence).toHaveLength(0);
    expect(await storedFiles()).toEqual([]);
  });
});

describe('SRS-70 AC-e: akses lintas gudang atau lintas role ditolak', () => {
  it('WAREHOUSE gudang lain tidak dapat membaca metadata atau content (404, tanpa kebocoran)', async () => {
    const seeded = await seedEvidence();

    const meta = await request(app).get(`/api/v1/evidence/${seeded.id}`).set('Cookie', cookieFor(SESSIONS.warehouseB));
    const content = await request(app).get(`/api/v1/evidence/${seeded.id}/content`).set('Cookie', cookieFor(SESSIONS.warehouseB));

    expect([meta.status, content.status]).toEqual([404, 404]);
    expect(JSON.stringify([meta.body, content.body])).not.toContain(seeded.key);
    expect(JSON.stringify([meta.body, content.body])).not.toContain(WAREHOUSE_A);
  });

  it.each([
    ['WAREHOUSE ke baris stok gudang lain', 'warehouseA', LINE_B],
    ['WAREHOUSE ke baris stok ACTUAL', 'warehouseA', LINE_ACTUAL],
    ['PURCHASING (bukan peran UC-11)', 'purchasing', LINE_A],
  ])('unggah %s ditolak 403 tanpa baris, key, atau file', async (_label, who, line) => {
    const response = await upload(SESSIONS[who], { line });

    expect(response.status).toBe(403);
    expect(db.evidence).toHaveLength(0);
    expect(db.keys).toHaveLength(0);
    expect(await storedFiles()).toEqual([]);
  });
});

describe('SRS-70 AC-f: audit tanpa data sensitif', () => {
  it('audit SUCCESS unggah hanya memuat evidence_id dan stock_line_id', async () => {
    const seeded = await seedEvidence();

    expect(db.audit).toEqual([
      { action: 'evidence.create', outcome: 'SUCCESS', context_safe: { evidence_id: seeded.id, stock_line_id: LINE_A } },
    ]);
    expect(JSON.stringify(db.audit)).not.toContain(seeded.key);
    expect(JSON.stringify(db.audit)).not.toContain(seeded.hash);
  });

  // TEMUAN SRS70-02 (diperbaiki): penolakan unggah di route evidence dicatat sebagai audit DENIED
  // pada transaksi terpisah, dengan konteks yang hanya memuat referensi baris stok.
  it('penolakan unggah lintas gudang menulis audit evidence.create DENIED tanpa data sensitif', async () => {
    const response = await upload(SESSIONS.warehouseA, { line: LINE_B });

    expect(response.status).toBe(403);
    expect(db.audit).toEqual([
      { action: 'evidence.create', outcome: 'DENIED', context_safe: { stock_line_id: LINE_B } },
    ]);
    const auditText = JSON.stringify(db.audit);
    expect(auditText).not.toContain('UJI-bukti');
    expect(auditText).not.toMatch(/private_storage_key|file_hash|file_name/);
  });

  it('penolakan unggah ke baris ACTUAL juga menulis audit DENIED', async () => {
    const response = await upload(SESSIONS.warehouseA, { line: LINE_ACTUAL });

    expect(response.status).toBe(403);
    expect(db.audit).toEqual([
      { action: 'evidence.create', outcome: 'DENIED', context_safe: { stock_line_id: LINE_ACTUAL } },
    ]);
  });
});
