import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../apps/api/src/app.js';
import { env } from '../../apps/api/src/config/env.js';
import { closeDbPool, getDbPool } from '../../apps/api/src/shared/db/pool.js';

/**
 * SRS-70: verifikasi keamanan sesi, evidence, dan otorisasi dengan sesi login
 * nyata terhadap PostgreSQL UJI. Hanya berjalan bila SIRIS_RUN_PG_IMPORT_TESTS=true
 * dan PRIVATE_STORAGE_ROOT tersedia (CI). Semua data dibuat mandiri per run.
 */
const enabled = process.env.SIRIS_RUN_PG_IMPORT_TESTS === 'true' && Boolean(process.env.PRIVATE_STORAGE_ROOT);
const app = createApp();
const fixtureRoot = new URL('../../database/fixtures/uji/', import.meta.url);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'latin1');

interface AuthClient { cookie: string; csrf: string; actorId: string; warehouseIds: string[]; }

async function loginWith(username: string, password: string): Promise<AuthClient> {
  const response = await request(app).post('/api/v1/auth/login')
    .set('Origin', env.ALLOWED_ORIGIN)
    .send({ username, password });
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  const cookies = response.headers['set-cookie'] as unknown as string[];
  const cookie = cookies.map((item) => item.split(';')[0]).join('; ');
  const csrf = cookie.match(/(?:^|;\s*)siris_csrf=([^;]+)/)?.[1];
  expect(csrf).toBeTruthy();
  return {
    cookie,
    csrf: decodeURIComponent(csrf ?? ''),
    actorId: response.body.data.actor.account_id as string,
    warehouseIds: (response.body.data.actor.warehouses ?? []).map((warehouse: { id: string }) => warehouse.id),
  };
}

function credentials(role: 'WAREHOUSE' | 'MANAGEMENT') {
  const username = process.env[`SIRIS_UJI_${role}_USERNAME`] ?? '';
  const password = process.env[`SIRIS_UJI_${role}_PASSWORD`] ?? '';
  expect(username).not.toBe('');
  expect(password).not.toBe('');
  return { username, password };
}

function csrfHeaders(client: AuthClient) {
  return { Cookie: client.cookie, 'X-CSRF-Token': client.csrf, Origin: env.ALLOWED_ORIGIN };
}

function expectNoSensitiveEvidenceFields(body: unknown) {
  const text = JSON.stringify(body);
  expect(text).not.toContain('private_storage_key');
  expect(text).not.toContain('file_hash');
  expect(text).not.toContain('storage_key');
}

async function stageStockLine(client: AuthClient, warehouseId: string, runTag: string): Promise<string> {
  const pool = getDbPool();
  const cutoffId = randomUUID();
  await pool.query(
    `INSERT INTO cutoff_contexts(id,warehouse_id,cutoff_date,cutoff_time,mode,status)
     VALUES($1,$2,'2026-12-12','23:59:00','UJI','SIMULATED')`,
    [cutoffId, warehouseId],
  );
  const fixture = JSON.parse((await readFile(fileURLToPath(new URL('stock.proposed-0.1.json', fixtureRoot)))).toString('utf8')) as {
    metadata: Record<string, unknown>;
  };
  fixture.metadata = {
    ...fixture.metadata,
    source_reference: `${String(fixture.metadata.source_reference)}-${runTag}`,
    cutoff_id: cutoffId,
  };
  const staged = await request(app).post('/api/v1/imports')
    .set(csrfHeaders(client))
    .field('metadata', JSON.stringify({ ...fixture.metadata, warehouse_id: warehouseId }))
    .attach('file', Buffer.from(JSON.stringify(fixture)), 'stock.proposed-0.1.json');
  expect(staged.status, JSON.stringify(staged.body)).toBe(201);
  const batchId = staged.body.data.batch_id as string;
  const validated = await request(app).post(`/api/v1/imports/${batchId}/validation`)
    .set(csrfHeaders(client)).send({});
  expect(validated.status, JSON.stringify(validated.body)).toBe(200);
  expect(validated.body.data.status).toBe('VALID');
  const issues = validated.body.data.issues as Array<{ id: string; severity: string }>;
  const committed = await request(app).post(`/api/v1/imports/${batchId}/commit`)
    .set(csrfHeaders(client))
    .set('Idempotency-Key', randomUUID())
    .send({
      preview_fingerprint: validated.body.data.fingerprint,
      acknowledged_warnings: issues.filter((issue) => issue.severity === 'WARNING').map((issue) => issue.id),
    });
  expect(committed.status, JSON.stringify(committed.body)).toBe(200);
  const line = await pool.query<{ id: string }>(
    `SELECT l.id::text AS id FROM stock_lines l JOIN stock_snapshots s ON s.id=l.snapshot_id
     WHERE s.batch_id=$1 ORDER BY l.created_at DESC LIMIT 1`,
    [batchId],
  );
  expect(line.rows).toHaveLength(1);
  return line.rows[0].id;
}

interface SecurityFixture {
  warehouseId: string;
  scopeWarehouseId: string;
  stockLineId: string;
  owner: AuthClient;
  management: AuthClient;
  scopeUser: AuthClient;
}

/** Menyiapkan gudang uji, akun scope ber-role WAREHOUSE di gudang lain, dan satu stock line UJI. */
async function prepareFixture(prefix: string): Promise<SecurityFixture> {
  const runTag = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  const pool = getDbPool();
  const insertWarehouse = async (code: string, label: string) => (await pool.query<{ id: string }>(
    `INSERT INTO warehouses(code,name,description,is_active)
     VALUES($1,$2,$3,TRUE) RETURNING id::text AS id`,
    [`${code}-${runTag.slice(-8)}`, `${label} ${runTag}`, 'Isolasi uji keamanan SRS-70'],
  )).rows[0].id;
  const warehouseId = await insertWarehouse(`${prefix}A`, 'Gudang SRS-70');
  const scopeWarehouseId = await insertWarehouse(`${prefix}B`, 'Gudang scope SRS-70');
  const warehouse = credentials('WAREHOUSE');
  const management = credentials('MANAGEMENT');
  await pool.query(
    `INSERT INTO user_warehouses(user_id,warehouse_id)
     SELECT id,$1 FROM users WHERE username = ANY($2::text[])`,
    [warehouseId, [warehouse.username, management.username]],
  );
  const scopeUsername = `uji_s70_${runTag.replace(/[^a-z0-9]/gi, '').slice(-12)}`;
  const scopeUser = await pool.query<{ id: string }>(
    `INSERT INTO users(username,password_hash,full_name,role,is_active)
     SELECT $1,password_hash,$2,'WAREHOUSE',TRUE FROM users WHERE username=$3 RETURNING id::text AS id`,
    [scopeUsername, `Akun scope SRS-70 ${runTag}`, warehouse.username],
  );
  expect(scopeUser.rows).toHaveLength(1);
  await pool.query('INSERT INTO user_warehouses(user_id,warehouse_id) VALUES($1,$2)', [scopeUser.rows[0].id, scopeWarehouseId]);

  const owner = await loginWith(warehouse.username, warehouse.password);
  const managementClient = await loginWith(management.username, management.password);
  const scopeClient = await loginWith(scopeUsername, warehouse.password);
  expect(owner.warehouseIds).toContain(warehouseId);
  expect(managementClient.warehouseIds).toContain(warehouseId);
  expect(scopeClient.warehouseIds).toContain(scopeWarehouseId);
  expect(scopeClient.warehouseIds).not.toContain(warehouseId);

  const stockLineId = await stageStockLine(owner, warehouseId, runTag);
  return { warehouseId, scopeWarehouseId, stockLineId, owner, management: managementClient, scopeUser: scopeClient };
}

function uploadEvidence(client: AuthClient, stockLineId: string, bytes: Buffer, contentType = 'image/png') {
  return request(app).post('/api/v1/evidence')
    .set(csrfHeaders(client))
    .set('Idempotency-Key', randomUUID())
    .field('stock_line_id', stockLineId)
    .attach('file', bytes, { filename: 'UJI-bukti-srs70.png', contentType });
}

async function evidenceCount(stockLineId: string): Promise<number> {
  const result = await getDbPool().query<{ count: string }>(
    'SELECT count(*)::text AS count FROM evidence WHERE stock_line_id=$1', [stockLineId],
  );
  return Number(result.rows[0].count);
}

describe.skipIf(!enabled)('SRS-70 PostgreSQL keamanan sesi, evidence, dan otorisasi', () => {
  afterAll(async () => closeDbPool());

  it('evidence: Management, lintas gudang, file tidak sah, CSRF, dan sesi tidak sah ditolak tanpa bocor data', async () => {
    const pool = getDbPool();
    const fixture = await prepareFixture('S7');
    const created = await uploadEvidence(fixture.owner, fixture.stockLineId, PNG);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expectNoSensitiveEvidenceFields(created.body);
    const evidenceId = created.body.data.evidence_id as string;
    expect(await evidenceCount(fixture.stockLineId)).toBe(1);

    // AC-a: Management tidak memperoleh metadata, content, atau storage key.
    const managementMeta = await request(app).get(`/api/v1/evidence/${evidenceId}`).set({ Cookie: fixture.management.cookie });
    expect(managementMeta.status).toBe(403);
    expectNoSensitiveEvidenceFields(managementMeta.body);
    const managementContent = await request(app).get(`/api/v1/evidence/${evidenceId}/content`).set({ Cookie: fixture.management.cookie });
    expect(managementContent.status).toBe(403);
    expect(managementContent.headers['content-type']).not.toBe('image/png');
    expectNoSensitiveEvidenceFields(managementContent.body);
    const managementUpload = await uploadEvidence(fixture.management, fixture.stockLineId, PNG);
    expect(managementUpload.status).toBe(403);

    // Pemilik sah tetap memperoleh metadata tanpa kolom privat.
    const ownerMeta = await request(app).get(`/api/v1/evidence/${evidenceId}`).set({ Cookie: fixture.owner.cookie });
    expect(ownerMeta.status).toBe(200);
    expect(Object.keys(ownerMeta.body.data).sort()).toEqual(['evidence_id', 'file_name', 'media_type', 'size_bytes', 'stock_line_id']);
    const ownerContent = await request(app).get(`/api/v1/evidence/${evidenceId}/content`).set({ Cookie: fixture.owner.cookie });
    expect(ownerContent.status).toBe(200);
    expect(ownerContent.headers['cache-control']).toContain('no-store');
    expect(ownerContent.headers['content-disposition']).toMatch(/^attachment/);

    // AC-e: role WAREHOUSE di gudang lain tidak dapat membaca atau mengunggah.
    const scopeMeta = await request(app).get(`/api/v1/evidence/${evidenceId}`).set({ Cookie: fixture.scopeUser.cookie });
    expect(scopeMeta.status).toBe(404);
    expect(JSON.stringify(scopeMeta.body)).not.toContain(fixture.warehouseId);
    const scopeContent = await request(app).get(`/api/v1/evidence/${evidenceId}/content`).set({ Cookie: fixture.scopeUser.cookie });
    expect(scopeContent.status).toBe(404);
    const scopeUpload = await uploadEvidence(fixture.scopeUser, fixture.stockLineId, PNG);
    expect(scopeUpload.status).toBe(403);
    expectNoSensitiveEvidenceFields(scopeUpload.body);

    // AC-b: file tidak sah ditolak tanpa baris evidence baru.
    const wrongType = await uploadEvidence(fixture.owner, fixture.stockLineId, Buffer.from('teks biasa'), 'text/plain');
    expect(wrongType.status).toBe(422);
    expect(wrongType.body.error.code).toBe('INVALID_FILE');
    const wrongSignature = await uploadEvidence(fixture.owner, fixture.stockLineId, PDF_BYTES, 'image/png');
    expect(wrongSignature.status).toBe(422);
    expect(wrongSignature.body.error.code).toBe('INVALID_FILE');
    expectNoSensitiveEvidenceFields(wrongSignature.body);
    const missingTarget = await uploadEvidence(fixture.owner, randomUUID(), PNG);
    expect(missingTarget.status).toBe(404);

    // AC-d: perubahan data tanpa CSRF yang benar ditolak.
    const noCsrf = await request(app).post('/api/v1/evidence')
      .set({ Cookie: fixture.owner.cookie, Origin: env.ALLOWED_ORIGIN })
      .set('Idempotency-Key', randomUUID())
      .field('stock_line_id', fixture.stockLineId)
      .attach('file', PNG, { filename: 'UJI-bukti-srs70.png', contentType: 'image/png' });
    expect(noCsrf.status).toBe(403);
    const tamperedCsrf = await request(app).post('/api/v1/evidence')
      .set({ ...csrfHeaders(fixture.owner), 'X-CSRF-Token': fixture.management.csrf })
      .set('Idempotency-Key', randomUUID())
      .field('stock_line_id', fixture.stockLineId)
      .attach('file', PNG, { filename: 'UJI-bukti-srs70.png', contentType: 'image/png' });
    expect(tamperedCsrf.status).toBe(403);

    // AC-c: tanpa sesi atau dengan sesi yang sudah logout ditolak.
    const noSession = await request(app).get(`/api/v1/evidence/${evidenceId}`);
    expect(noSession.status).toBe(401);
    const noSessionUpload = await request(app).post('/api/v1/evidence')
      .set({ Origin: env.ALLOWED_ORIGIN, 'X-CSRF-Token': fixture.owner.csrf })
      .set('Idempotency-Key', randomUUID())
      .field('stock_line_id', fixture.stockLineId)
      .attach('file', PNG, { filename: 'UJI-bukti-srs70.png', contentType: 'image/png' });
    expect(noSessionUpload.status).toBe(401);
    const logout = await request(app).post('/api/v1/auth/logout').set(csrfHeaders(fixture.scopeUser)).send({});
    expect(logout.status, JSON.stringify(logout.body)).toBeLessThan(300);
    const afterLogout = await request(app).get(`/api/v1/evidence/${evidenceId}`).set({ Cookie: fixture.scopeUser.cookie });
    expect(afterLogout.status).toBe(401);

    // Tidak ada penolakan di atas yang menambah baris evidence.
    expect(await evidenceCount(fixture.stockLineId)).toBe(1);
    const successAudit = await pool.query<{ outcome: string; context_safe: Record<string, unknown> }>(
      "SELECT outcome, context_safe FROM audit_events WHERE action='evidence.create' AND context_safe->>'evidence_id'=$1",
      [evidenceId],
    );
    expect(successAudit.rows).toHaveLength(1);
    expect(successAudit.rows[0].outcome).toBe('SUCCESS');
    expect(Object.keys(successAudit.rows[0].context_safe).sort()).toEqual(['evidence_id', 'stock_line_id']);
  }, 120_000);

  it('audit penolakan import lintas gudang tercatat DENIED tanpa data sensitif', async () => {
    const pool = getDbPool();
    const fixture = await prepareFixture('S8');
    const fixtureFile = JSON.parse((await readFile(fileURLToPath(new URL('stock.proposed-0.1.json', fixtureRoot)))).toString('utf8')) as {
      metadata: Record<string, unknown>;
    };
    const denied = await request(app).post('/api/v1/imports')
      .set(csrfHeaders(fixture.scopeUser))
      .field('metadata', JSON.stringify({ ...fixtureFile.metadata, warehouse_id: fixture.warehouseId, cutoff_id: randomUUID() }))
      .attach('file', Buffer.from(JSON.stringify(fixtureFile)), 'stock.proposed-0.1.json');
    expect(denied.status).toBe(403);
    const audit = await pool.query<{ outcome: string; reason_code: string; batch_id: string | null; context_safe: Record<string, unknown> }>(
      `SELECT outcome, reason_code, batch_id::text AS batch_id, context_safe FROM audit_events
       WHERE action='import.stage' AND actor_id=$1 AND warehouse_id=$2`,
      [fixture.scopeUser.actorId, fixture.warehouseId],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({ outcome: 'DENIED', reason_code: 'ACCESS_DENIED', batch_id: null });
    expect(audit.rows[0].context_safe).toEqual({ kind: 'STOCK' });
  }, 120_000);

  // TEMUAN SRS70-02 (diperbaiki): penolakan unggah evidence lintas gudang tercatat DENIED.
  it('penolakan unggah evidence lintas gudang menulis audit evidence.create DENIED tanpa data sensitif', async () => {
    const pool = getDbPool();
    const fixture = await prepareFixture('S9');
    const denied = await uploadEvidence(fixture.scopeUser, fixture.stockLineId, PNG);
    expect(denied.status).toBe(403);
    const audit = await pool.query<{ outcome: string; reason_code: string; batch_id: string | null; context_safe: Record<string, unknown> }>(
      `SELECT outcome, reason_code, batch_id::text AS batch_id, context_safe FROM audit_events
       WHERE action='evidence.create' AND actor_id=$1`,
      [fixture.scopeUser.actorId],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({ outcome: 'DENIED', reason_code: 'ACCESS_DENIED', batch_id: null });
    expect(audit.rows[0].context_safe).toEqual({ stock_line_id: fixture.stockLineId });
    expect(JSON.stringify(audit.rows)).not.toMatch(/private_storage_key|file_hash|UJI-bukti/);
    expect(await evidenceCount(fixture.stockLineId)).toBe(0);
  }, 120_000);
});
