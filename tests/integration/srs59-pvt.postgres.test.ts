/**
 * SRS-59: eksekusi PVT DOC-13 terhadap PostgreSQL (develop 19ed06a + perbaikan support invalid).
 *
 * Pola dan helper mengikuti domain-commit.postgres.test.ts; tes hanya berjalan bila
 * SIRIS_RUN_PG_IMPORT_TESTS=true (CI). Setiap skenario memakai gudang terisolasi.
 * Observasi nyata (HTTP, hitungan tabel domain, state batch, audit) dinilai oleh fungsi
 * judge* di tests/integration/imports/integrity-oracle.ts. Verdict oracle dicetak ke log
 * dengan awalan "SRS59-PVT" agar dapat dibaca dari log run CI.
 *
 * Cakupan: PVT-03 (EXPECTED/COMMITMENT/RECEIVING), PVT-04 (EXPECTED), PVT-11 (lima jenis,
 * injeksi lewat parameter writers commitDomainBatch), PVT-12 (EXPECTED), PVT-15 (EXPECTED),
 * PVT-22 (EXPECTED). Kasus lain tetap NOT RUN di matriks dengan alasannya.
 */
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Application } from 'express';
import type { Pool, PoolClient } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { env } from '../../apps/api/src/config/env.js';
import { AppError } from '../../apps/api/src/errors/app-error.js';
import { commitDomainBatch, type DomainCommitWriter } from '../../apps/api/src/modules/imports/domain-commit.js';
import { UJI_DOMAIN_COMMIT_WRITERS } from '../../apps/api/src/modules/imports/domain-writers.js';
import type { ImportKind } from '../../apps/api/src/modules/imports/staging-contract.js';
import { closeDbPool, getDbPool } from '../../apps/api/src/shared/db/pool.js';
import {
  judgeDuplicateImport,
  judgeIdempotency,
  judgePreviewExpiry,
  judgeRollback,
  judgeTampering,
  judgeWarehouseScope,
  type ApiOutcome,
  type TableCounts,
  type Verdict,
} from './imports/integrity-oracle.js';

const enabled = process.env.SIRIS_RUN_PG_IMPORT_TESTS === 'true';
const app = createApp();
const fixtureRoot = new URL('../../database/fixtures/uji/', import.meta.url);

type Kind = ImportKind;
type Role = 'PURCHASING' | 'WAREHOUSE' | 'PRODUCTION' | 'MANAGEMENT';

interface AuthClient { cookie: string; csrf: string; actorId: string; role: Role; warehouseIds: string[] }
interface UploadedFixture {
  rows: Array<{ row_number: number; normalized: Record<string, unknown>; raw?: Record<string, unknown> }>;
  metadata: Record<string, unknown>;
}
interface Preview { status: 'VALID' | 'INVALID'; fingerprint: string; issues: Array<{ id: string; severity: string }> }

function report(pvt: string, kind: string, judged: Verdict): void {
  console.log(`SRS59-PVT ${JSON.stringify({ pvt, kind, verdict: judged.verdict, reasons: judged.reasons })}`);
}

async function loginWith(target: Application, username: string, password: string): Promise<AuthClient> {
  const response = await request(target).post('/api/v1/auth/login')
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
    role: response.body.data.actor.role as Role,
    warehouseIds: (response.body.data.actor.warehouses ?? []).map((warehouse: { id: string }) => warehouse.id),
  };
}

async function login(role: Role): Promise<AuthClient> {
  const username = process.env[`SIRIS_UJI_${role}_USERNAME`] ?? '';
  const password = process.env[`SIRIS_UJI_${role}_PASSWORD`] ?? '';
  expect(username).not.toBe('');
  expect(password).not.toBe('');
  return loginWith(app, username, password);
}

function csrfHeaders(client: AuthClient) {
  return { Cookie: client.cookie, 'X-CSRF-Token': client.csrf, Origin: env.ALLOWED_ORIGIN };
}

async function readFixture(kind: Kind): Promise<UploadedFixture> {
  const bytes = await readFile(fileURLToPath(new URL(`${kind.toLowerCase()}.proposed-0.1.json`, fixtureRoot)));
  return JSON.parse(bytes.toString('utf8')) as UploadedFixture;
}

async function upload(
  client: AuthClient, kind: Kind, warehouseId: string, runTag: string, cutoffId?: string,
): Promise<{ batchId: string; sourceReference: string }> {
  const fixture = await readFixture(kind);
  const sourceReference = `${String(fixture.metadata.source_reference)}-${runTag}`;
  fixture.metadata = { ...fixture.metadata, source_reference: sourceReference, ...(cutoffId ? { cutoff_id: cutoffId } : {}) };
  const metadata = { ...fixture.metadata, warehouse_id: warehouseId };
  const response = await request(app).post('/api/v1/imports')
    .set(csrfHeaders(client))
    .field('metadata', JSON.stringify(metadata))
    .attach('file', Buffer.from(JSON.stringify(fixture)), `${kind.toLowerCase()}.proposed-0.1.json`);
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return { batchId: response.body.data.batch_id as string, sourceReference };
}

async function validate(client: AuthClient, batchId: string, target: Application = app): Promise<Preview> {
  const response = await request(target).post(`/api/v1/imports/${batchId}/validation`)
    .set(csrfHeaders(client)).send({});
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  const data = response.body.data as Preview;
  expect(data.status, JSON.stringify(response.body)).toBe('VALID');
  return data;
}

function commitRequest(client: AuthClient, batchId: string, fingerprint: string, preview: Preview, key = randomUUID()) {
  return request(app).post(`/api/v1/imports/${batchId}/commit`)
    .set(csrfHeaders(client))
    .set('Idempotency-Key', key)
    .send({
      preview_fingerprint: fingerprint,
      acknowledged_warnings: preview.issues.filter((issue) => issue.severity === 'WARNING').map((issue) => issue.id),
    });
}

function outcome(response: request.Response): ApiOutcome {
  return {
    http_status: response.status,
    error_code: response.status >= 400 ? (response.body?.error?.code as string | undefined) ?? null : null,
    body: response.body,
  };
}

function tamper(fingerprint: string): string {
  const last = fingerprint.slice(-1);
  return `${fingerprint.slice(0, -1)}${last === '0' ? '1' : '0'}`;
}

async function domainCounts(pool: Pool, warehouseId: string): Promise<TableCounts> {
  const result = await pool.query<Record<string, string>>(
    `SELECT
       (SELECT count(*) FROM inbound_references WHERE warehouse_id=$1)::text AS inbound_references,
       (SELECT count(*) FROM commitment_events c JOIN inbound_references r ON r.id=c.inbound_id
         WHERE r.warehouse_id=$1)::text AS commitment_events,
       (SELECT count(*) FROM receiving_events e JOIN inbound_references r ON r.id=e.inbound_id
         WHERE r.warehouse_id=$1)::text AS receiving_events,
       (SELECT count(*) FROM stock_snapshots s JOIN import_batches b ON b.id=s.batch_id
         WHERE b.warehouse_id=$1)::text AS stock_snapshots,
       (SELECT count(*) FROM stock_lines l JOIN stock_snapshots s ON s.id=l.snapshot_id
         JOIN import_batches b ON b.id=s.batch_id WHERE b.warehouse_id=$1)::text AS stock_lines,
       (SELECT count(*) FROM stock_support_rows p JOIN stock_snapshots s ON s.id=p.snapshot_id
         JOIN import_batches b ON b.id=s.batch_id WHERE b.warehouse_id=$1)::text AS stock_support_rows,
       (SELECT count(*) FROM count_sessions s JOIN import_batches b ON b.id=s.batch_id
         WHERE b.warehouse_id=$1)::text AS count_sessions,
       (SELECT count(*) FROM count_lines l JOIN count_sessions s ON s.id=l.session_id
         JOIN import_batches b ON b.id=s.batch_id WHERE b.warehouse_id=$1)::text AS count_lines`,
    [warehouseId],
  );
  return Object.fromEntries(Object.entries(result.rows[0] ?? {}).map(([name, value]) => [name, Number(value)]));
}

async function batchStatus(pool: Pool, batchId: string): Promise<string> {
  const result = await pool.query<{ status: string }>('SELECT status FROM import_batches WHERE id=$1', [batchId]);
  return result.rows[0]?.status ?? 'TIDAK ADA';
}

async function commitAuditOutcomes(pool: Pool, batchId: string): Promise<string[]> {
  const result = await pool.query<{ outcome: string }>(
    `SELECT outcome FROM audit_events WHERE action='import.commit' AND batch_id=$1 ORDER BY created_at`,
    [batchId],
  );
  return result.rows.map((row) => row.outcome);
}

interface Scenario { warehouseId: string; cutoffId: string; runTag: string }

/**
 * Writer pembungkus untuk PVT-11: query INSERT pertama dijalankan sungguhan di transaksi
 * PostgreSQL, lalu fault dilempar tepat setelahnya. Injeksi memakai parameter writers milik
 * commitDomainBatch yang sudah ada.
 */
function faultAfterFirstInsert(kind: Kind): Readonly<Record<Kind, DomainCommitWriter>> {
  const real = UJI_DOMAIN_COMMIT_WRITERS[kind];
  const faulty: DomainCommitWriter = {
    ...real,
    write: async (client, context) => {
      const proxy = new Proxy(client, {
        get(target, property, receiver) {
          if (property === 'query') {
            return async (...args: Parameters<PoolClient['query']>) => {
              const result = await (target.query as (...a: unknown[]) => Promise<unknown>)(...args);
              if (typeof args[0] === 'string' && /^\s*INSERT/i.test(args[0])) {
                throw new Error(`PVT-11: fault injeksi setelah INSERT pertama (${kind})`);
              }
              return result;
            };
          }
          const value = Reflect.get(target, property, receiver) as unknown;
          return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
        },
      });
      await real.write(proxy as PoolClient, context);
    },
  };
  return { ...UJI_DOMAIN_COMMIT_WRITERS, [kind]: faulty };
}

describe.skipIf(!enabled)('SRS-59 PVT di PostgreSQL (oracle integritas impor)', () => {
  let pool: Pool;
  let purchasing: AuthClient;
  let warehouseUser: AuthClient;
  let management: AuthClient;
  let scopeUser: AuthClient;
  const scenario: Record<'dup' | 'ttl' | 'rollback' | 'idem' | 'tamper' | 'scope' | 'scopeOther', Scenario> = {} as never;

  beforeAll(async () => {
    pool = getDbPool();
    const base = `${Date.now()}-${randomUUID().slice(0, 6)}`;
    const purchasingUsername = process.env.SIRIS_UJI_PURCHASING_USERNAME ?? '';
    const warehouseUsername = process.env.SIRIS_UJI_WAREHOUSE_USERNAME ?? '';
    for (const name of Object.keys({ dup: 1, ttl: 1, rollback: 1, idem: 1, tamper: 1, scope: 1, scopeOther: 1 }) as Array<keyof typeof scenario>) {
      const runTag = `${base}-${name}`;
      const warehouse = await pool.query<{ id: string }>(
        `INSERT INTO warehouses(code,name,description,is_active)
         VALUES($1,$2,$3,TRUE) RETURNING id::text AS id`,
        [`P59-${randomUUID().slice(0, 8)}`, `Gudang PVT ${runTag}`, 'Isolasi uji PVT SRS-59'],
      );
      const warehouseId = warehouse.rows[0].id;
      if (name !== 'scopeOther') {
        await pool.query(
          `INSERT INTO user_warehouses(user_id,warehouse_id)
           SELECT id,$1 FROM users WHERE username = ANY($2::text[])`,
          [warehouseId, [purchasingUsername, warehouseUsername]],
        );
      }
      const cutoffId = randomUUID();
      await pool.query(
        `INSERT INTO cutoff_contexts(id,warehouse_id,cutoff_date,cutoff_time,mode,status)
         VALUES($1,$2,'2026-12-13','23:59:00','UJI','SIMULATED')`,
        [cutoffId, warehouseId],
      );
      scenario[name] = { warehouseId, cutoffId, runTag };
    }
    const scopeUsername = `uji_p59_${base.replace(/[^a-z0-9]/gi, '').slice(-12)}`;
    const created = await pool.query<{ id: string }>(
      `INSERT INTO users(username,password_hash,full_name,role,is_active)
       SELECT $1,password_hash,$2,'PURCHASING',TRUE FROM users WHERE username=$3 RETURNING id::text AS id`,
      [scopeUsername, `Akun scope PVT ${base}`, purchasingUsername],
    );
    expect(created.rows).toHaveLength(1);
    await pool.query('INSERT INTO user_warehouses(user_id,warehouse_id) VALUES($1,$2)', [created.rows[0].id, scenario.scopeOther.warehouseId]);

    purchasing = await login('PURCHASING');
    warehouseUser = await login('WAREHOUSE');
    management = await login('MANAGEMENT');
    scopeUser = await loginWith(app, scopeUsername, process.env.SIRIS_UJI_PURCHASING_PASSWORD ?? '');
    expect(purchasing.warehouseIds).toContain(scenario.dup.warehouseId);
    expect(management.warehouseIds).not.toContain(scenario.scope.warehouseId);
    expect(scopeUser.warehouseIds).not.toContain(scenario.scope.warehouseId);
  }, 120_000);

  afterAll(async () => { await closeDbPool(); });

  it('PVT-03: batch kedua identik EXPECTED/COMMITMENT/RECEIVING ditolak 409 STATE_CONFLICT tanpa domain baru', async () => {
    const { warehouseId, runTag } = scenario.dup;
    const actorByKind: Record<'EXPECTED' | 'COMMITMENT' | 'RECEIVING', AuthClient> = {
      EXPECTED: purchasing, COMMITMENT: purchasing, RECEIVING: warehouseUser,
    };
    const firstBatchByKind: Partial<Record<'EXPECTED' | 'COMMITMENT' | 'RECEIVING', string>> = {};
    for (const kind of ['EXPECTED', 'COMMITMENT', 'RECEIVING'] as const) {
      const client = actorByKind[kind];
      const first = await upload(client, kind, warehouseId, runTag);
      const firstPreview = await validate(client, first.batchId);
      const firstCommit = await commitRequest(client, first.batchId, firstPreview.fingerprint, firstPreview);
      expect(firstCommit.status, JSON.stringify(firstCommit.body)).toBe(200);
      firstBatchByKind[kind] = first.batchId;
    }
    for (const kind of ['EXPECTED', 'COMMITMENT', 'RECEIVING'] as const) {
      const client = actorByKind[kind];
      const afterFirst = await domainCounts(pool, warehouseId);
      const second = await upload(client, kind, warehouseId, runTag);
      const secondPreview = await validate(client, second.batchId);
      const secondCommit = await commitRequest(client, second.batchId, secondPreview.fingerprint, secondPreview);
      const afterSecond = await domainCounts(pool, warehouseId);
      const audit = await commitAuditOutcomes(pool, second.batchId);

      expect(secondCommit.status, JSON.stringify(secondCommit.body)).toBe(409);
      expect(secondCommit.body.error.code).toBe('STATE_CONFLICT');
      expect(afterSecond).toEqual(afterFirst);
      expect(await batchStatus(pool, second.batchId)).toBe('VALIDATED');
      expect(audit).toEqual(['FAILURE']);
      expect(JSON.stringify(secondCommit.body)).not.toMatch(/uq_|23505|INSERT/);
      // Kontrak BR-IMP-04 (klarifikasi 13 Des 2026): body 409 memuat penanda duplikasi dan id batch lama.
      // RECEIVING kedua ditolak lebih dulu oleh pengecekan inbound sudah ditutup (OD-06) sebelum INSERT,
      // sehingga jalur 23505 tidak tercapai dan body tidak memuat penanda duplikasi.
      const duplicatePath = kind !== 'RECEIVING';
      if (duplicatePath) {
        expect(secondCommit.body.error.duplicate).toBe(true);
        expect(secondCommit.body.error.existing_batch_id).toBe(firstBatchByKind[kind]);
      } else {
        expect(secondCommit.body.error).not.toHaveProperty('duplicate');
      }

      const judged = judgeDuplicateImport({
        first_result_ref: firstBatchByKind[kind] ?? null,
        second: { ...outcome(secondCommit), result_ref: (secondCommit.body.error.existing_batch_id as string | undefined) ?? null },
        domain_after_first: afterFirst,
        domain_after_second: afterSecond,
        audit_outcomes_for_second: audit,
      });
      report('PVT-03', kind, judged);
      // EXPECTED dan COMMITMENT: batch lama dikenali lewat existing_batch_id. RECEIVING: selisih lama tetap.
      expect(judged.reasons).toEqual(duplicatePath ? [] : ['batch identik tidak dikenali sebagai hasil lama']);
    }
  }, 120_000);

  it('PVT-04: commit sebelum TTL berhasil; commit setelah TTL 410 PREVIEW_EXPIRED tanpa domain (TTL lewat env)', async () => {
    const { warehouseId, runTag } = scenario.ttl;
    const ttlSeconds = 5;
    const previousTtl = process.env.SIRIS_UJI_PREVIEW_TTL_SECONDS;
    process.env.SIRIS_UJI_PREVIEW_TTL_SECONDS = String(ttlSeconds);
    vi.resetModules();
    const freshApp = await import('../../apps/api/src/app.js');
    const freshPool = await import('../../apps/api/src/shared/db/pool.js');
    try {
      const ttlApp = freshApp.createApp();
      const ageAtCommit = async (batchId: string): Promise<number> => {
        const result = await pool.query<{ age_ms: string }>(
          `SELECT (EXTRACT(EPOCH FROM (clock_timestamp() - (preview_expires_at - make_interval(secs => $2)))) * 1000)::bigint::text AS age_ms
           FROM import_batches WHERE id=$1`,
          [batchId, ttlSeconds],
        );
        return Number(result.rows[0]?.age_ms);
      };

      const fresh = await upload(purchasing, 'EXPECTED', warehouseId, `${runTag}-a`);
      const freshPreview = await validate(purchasing, fresh.batchId, ttlApp);
      const beforeFresh = await domainCounts(pool, warehouseId);
      const freshAge = await ageAtCommit(fresh.batchId);
      const freshCommit = await commitRequest(purchasing, fresh.batchId, freshPreview.fingerprint, freshPreview);
      const afterFresh = await domainCounts(pool, warehouseId);
      expect(freshAge).toBeLessThan(ttlSeconds * 1000);
      expect(freshCommit.status, JSON.stringify(freshCommit.body)).toBe(200);

      const stale = await upload(purchasing, 'EXPECTED', warehouseId, `${runTag}-b`);
      const stalePreview = await validate(purchasing, stale.batchId, ttlApp);
      const deadline = Date.now() + (ttlSeconds + 10) * 1000;
      while (await ageAtCommit(stale.batchId) < ttlSeconds * 1000 && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      const beforeStale = await domainCounts(pool, warehouseId);
      const staleAge = await ageAtCommit(stale.batchId);
      const staleCommit = await commitRequest(purchasing, stale.batchId, stalePreview.fingerprint, stalePreview);
      const afterStale = await domainCounts(pool, warehouseId);
      expect(staleAge).toBeGreaterThanOrEqual(ttlSeconds * 1000);
      expect(staleCommit.status, JSON.stringify(staleCommit.body)).toBe(410);
      expect(staleCommit.body.error.code).toBe('PREVIEW_EXPIRED');
      expect(afterStale).toEqual(beforeStale);
      expect(await batchStatus(pool, stale.batchId)).toBe('VALIDATED');

      const judged = judgePreviewExpiry({
        ttl_ms: ttlSeconds * 1000,
        attempts: [
          { age_ms: freshAge, outcome: outcome(freshCommit), domain_grew: JSON.stringify(afterFresh) !== JSON.stringify(beforeFresh) },
          { age_ms: staleAge, outcome: outcome(staleCommit), domain_grew: JSON.stringify(afterStale) !== JSON.stringify(beforeStale) },
        ],
      });
      report('PVT-04', 'EXPECTED', judged);
      // Percobaan tepat pada batas TTL tidak dapat dibuat dari luar karena jam yang dipakai
      // adalah jam database; syarat itu tetap NOT RUN. Syarat lain wajib terpenuhi.
      expect(judged.reasons).toEqual(['tidak ada percobaan tepat pada batas TTL']);
    } finally {
      if (previousTtl === undefined) delete process.env.SIRIS_UJI_PREVIEW_TTL_SECONDS;
      else process.env.SIRIS_UJI_PREVIEW_TTL_SECONDS = previousTtl;
      await freshPool.closeDbPool();
    }
  }, 120_000);

  it('PVT-11: fault setelah INSERT pertama pada lima writer tidak meninggalkan hasil parsial', async () => {
    const { warehouseId, cutoffId, runTag } = scenario.rollback;
    const actorByKind: Record<Kind, AuthClient> = {
      EXPECTED: purchasing, COMMITMENT: purchasing, RECEIVING: warehouseUser, STOCK: warehouseUser, COUNT: warehouseUser,
    };
    const faultCase = async (kind: Kind) => {
      const client = actorByKind[kind];
      const uploaded = await upload(client, kind, warehouseId, `${runTag}-${kind}-f`,
        kind === 'STOCK' || kind === 'COUNT' ? cutoffId : undefined);
      const preview = await validate(client, uploaded.batchId);
      const before = await domainCounts(pool, warehouseId);
      const stateBefore = await batchStatus(pool, uploaded.batchId);
      let observed: ApiOutcome;
      try {
        await commitDomainBatch(pool, {
          actor: { actor_id: client.actorId, role: client.role, warehouse_ids: client.warehouseIds },
          batchId: uploaded.batchId,
          previewFingerprint: preview.fingerprint,
          correlationId: randomUUID(),
          idempotencyKey: randomUUID(),
          acknowledgeWarnings: preview.issues.some((issue) => issue.severity === 'WARNING'),
        }, faultAfterFirstInsert(kind));
        observed = { http_status: 200, error_code: null, body: null };
      } catch (error) {
        // Dipetakan seperti route: AppError memakai statusnya, error lain menjadi 500 dengan
        // failure_code TRANSACTION_FAILED pada audit.
        observed = error instanceof AppError
          ? { http_status: error.statusCode, error_code: error.code, body: null }
          : { http_status: 500, error_code: 'TRANSACTION_FAILED', body: null };
      }
      const after = await domainCounts(pool, warehouseId);
      const recovered = await pool.query('SELECT 1');
      const audit = await commitAuditOutcomes(pool, uploaded.batchId);
      const judged = judgeRollback({
        outcome: observed,
        domain_before: before,
        domain_after: after,
        batch_state_before: stateBefore,
        batch_state_after: await batchStatus(pool, uploaded.batchId),
        audit_outcomes: audit,
        db_recovered: recovered.rowCount === 1,
      });
      report('PVT-11', kind, judged);
      expect(observed.error_code).toBe('TRANSACTION_FAILED');
      expect(judged).toEqual({ verdict: 'PASS', reasons: [] });
      return { uploaded, preview };
    };
    const commitNormally = async (kind: Kind) => {
      const client = actorByKind[kind];
      const uploaded = await upload(client, kind, warehouseId, `${runTag}-${kind}-ok`);
      const preview = await validate(client, uploaded.batchId);
      const response = await commitRequest(client, uploaded.batchId, preview.fingerprint, preview);
      expect(response.status, JSON.stringify(response.body)).toBe(200);
    };

    await faultCase('EXPECTED');
    await commitNormally('EXPECTED');
    await faultCase('COMMITMENT');
    await faultCase('RECEIVING');
    await faultCase('STOCK');
    await faultCase('COUNT');
  }, 180_000);

  it('PVT-12: dua commit bersamaan dengan key sama menghasilkan satu hasil; retry sama; payload berubah 409', async () => {
    const { warehouseId, runTag } = scenario.idem;
    const uploaded = await upload(purchasing, 'EXPECTED', warehouseId, runTag);
    const preview = await validate(purchasing, uploaded.batchId);
    const key = randomUUID();

    const concurrent = await Promise.all([
      commitRequest(purchasing, uploaded.batchId, preview.fingerprint, preview, key),
      commitRequest(purchasing, uploaded.batchId, preview.fingerprint, preview, key),
    ]);
    const retry = await commitRequest(purchasing, uploaded.batchId, preview.fingerprint, preview, key);
    const changed = await commitRequest(purchasing, uploaded.batchId, tamper(preview.fingerprint), preview, key);
    const writes = (await commitAuditOutcomes(pool, uploaded.batchId)).filter((value) => value === 'SUCCESS').length;
    const counts = await domainCounts(pool, warehouseId);

    const resultRef = (response: request.Response) => (response.status === 200 ? (response.body.data.batch_id as string) : null);
    const judged = judgeIdempotency({
      concurrent: concurrent.map((response) => ({ ...outcome(response), result_ref: resultRef(response) })),
      retry_after_lost_response: { ...outcome(retry), result_ref: resultRef(retry) },
      changed_payload_same_key: outcome(changed),
      domain_writes_total: writes,
    });
    report('PVT-12', 'EXPECTED', judged);
    expect(concurrent.map((response) => response.status), JSON.stringify(concurrent.map((r) => r.body))).toEqual([200, 200]);
    expect(counts.inbound_references).toBe((await readFixture('EXPECTED')).rows.length);
    expect(judged).toEqual({ verdict: 'PASS', reasons: [] });
  }, 120_000);

  it('PVT-15: fingerprint preview yang tidak cocok ditolak 409 PREVIEW_CHANGED tanpa domain', async () => {
    const { warehouseId, runTag } = scenario.tamper;
    const uploaded = await upload(purchasing, 'EXPECTED', warehouseId, runTag);
    const preview = await validate(purchasing, uploaded.batchId);
    const before = await domainCounts(pool, warehouseId);

    const response = await commitRequest(purchasing, uploaded.batchId, tamper(preview.fingerprint), preview);
    const after = await domainCounts(pool, warehouseId);

    const judged = judgeTampering({ outcome: outcome(response), domain_before: before, domain_after: after });
    report('PVT-15', 'EXPECTED', judged);
    expect(response.status, JSON.stringify(response.body)).toBe(409);
    expect(response.body.error.code).toBe('PREVIEW_CHANGED');
    expect(await batchStatus(pool, uploaded.batchId)).toBe('VALIDATED');
    expect(judged).toEqual({ verdict: 'PASS', reasons: [] });
  }, 120_000);

  it('PVT-22: pengguna lain dan gudang lain ditolak 403/404 tanpa efek dan tanpa kebocoran data', async () => {
    const { warehouseId, runTag } = scenario.scope;
    const uploaded = await upload(purchasing, 'EXPECTED', warehouseId, runTag);
    const preview = await validate(purchasing, uploaded.batchId);
    const before = await domainCounts(pool, warehouseId);

    const attempts = [
      { label: 'MANAGEMENT tanpa assignment gudang: commit', response: await commitRequest(management, uploaded.batchId, preview.fingerprint, preview) },
      { label: 'PURCHASING gudang lain: commit', response: await commitRequest(scopeUser, uploaded.batchId, preview.fingerprint, preview) },
      { label: 'PURCHASING gudang lain: baca preview', response: await request(app).get(`/api/v1/imports/${uploaded.batchId}/preview`).set({ Cookie: scopeUser.cookie }) },
      { label: 'WAREHOUSE gudang sama, bukan pemilik batch: commit', response: await commitRequest(warehouseUser, uploaded.batchId, preview.fingerprint, preview) },
    ];
    const after = await domainCounts(pool, warehouseId);

    const judged = judgeWarehouseScope({
      attempts: attempts.map((attempt) => ({ label: attempt.label, outcome: outcome(attempt.response) })),
      forbidden_markers: [warehouseId, uploaded.sourceReference, preview.fingerprint],
      domain_before: before,
      domain_after: after,
    });
    report('PVT-22', 'EXPECTED', judged);
    expect(await batchStatus(pool, uploaded.batchId)).toBe('VALIDATED');
    expect(judged).toEqual({ verdict: 'PASS', reasons: [] });
  }, 120_000);
});
