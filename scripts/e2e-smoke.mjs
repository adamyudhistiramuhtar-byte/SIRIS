#!/usr/bin/env node
/**
 * Smoke E2E SIRIS memakai Chrome sistem melalui playwright-core.
 *
 * Prasyarat:
 *   1. `npm run dev:api` dan `npm run dev:web` berjalan.
 *   2. Akun UJI ter-seed (SIRIS_UJI_*_USERNAME/PASSWORD di environment).
 *
 * Jalankan: `npm run test:e2e`
 * Variabel opsional:
 *   SIRIS_E2E_BASE_URL (default http://localhost:5173)
 *   SIRIS_CHROME_PATH   (default Chrome macOS)
 */
import { chromium } from 'playwright-core';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.SIRIS_E2E_BASE_URL ?? 'http://localhost:5173';
const CHROME =
  process.env.SIRIS_CHROME_PATH ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const fixture = fileURLToPath(
  new URL('../database/fixtures/uji/expected.proposed-0.1.json', import.meta.url),
);

const accounts = {
  PURCHASING: [
    process.env.SIRIS_UJI_PURCHASING_USERNAME ?? '',
    process.env.SIRIS_UJI_PURCHASING_PASSWORD ?? '',
  ],
  WAREHOUSE: [
    process.env.SIRIS_UJI_WAREHOUSE_USERNAME ?? '',
    process.env.SIRIS_UJI_WAREHOUSE_PASSWORD ?? '',
  ],
  PRODUCTION: [
    process.env.SIRIS_UJI_PRODUCTION_USERNAME ?? '',
    process.env.SIRIS_UJI_PRODUCTION_PASSWORD ?? '',
  ],
  MANAGEMENT: [
    process.env.SIRIS_UJI_MANAGEMENT_USERNAME ?? '',
    process.env.SIRIS_UJI_MANAGEMENT_PASSWORD ?? '',
  ],
};

if (!existsSync(CHROME)) {
  console.error(`ERROR: Chrome tidak ditemukan di ${CHROME}. Set SIRIS_CHROME_PATH.`);
  process.exit(2);
}
if (!existsSync(fixture)) {
  console.error(`ERROR: fixture tidak ditemukan: ${fixture}`);
  process.exit(2);
}
const missing = Object.entries(accounts).filter(([, [u, p]]) => !u || !p);
if (missing.length > 0) {
  console.error(`ERROR: kredensial UJI belum diisi untuk: ${missing.map(([r]) => r).join(', ')}`);
  process.exit(2);
}

const results = [];
const findings = { consoleErrors: [], pageErrors: [], failedRequests: [], httpErrors: [] };

function record(name, error) {
  results.push(error ? { name, status: 'FAIL', error: error.message } : { name, status: 'PASS' });
}

async function check(name, fn) {
  try {
    await fn();
    record(name);
    console.log(`PASS ${name}`);
  } catch (error) {
    record(name, error);
    console.error(`FAIL ${name}: ${error.message}`);
  }
}

function attachDiagnostics(page, role) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') findings.consoleErrors.push({ role, text: msg.text() });
  });
  page.on('pageerror', (err) => findings.pageErrors.push({ role, text: err.message }));
  page.on('requestfailed', (req) => {
    if (req.url().includes('/favicon')) return;
    findings.failedRequests.push({ role, url: req.url(), reason: req.failure()?.errorText });
  });
  page.on('response', (res) => {
    if (res.status() < 400) return;
    const url = res.url();
    if (url.includes('/auth/session') && res.status() === 401) return;
    if (url.includes('/favicon')) return;
    findings.httpErrors.push({ role, url, status: res.status() });
  });
}

async function login(context, role) {
  const [username, password] = accounts[role];
  const page = await context.newPage();
  attachDiagnostics(page, role);
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.fill('#username', username);
  await page.fill('#password', password);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 20000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  return page;
}

async function denied(page, path) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForURL((url) => url.pathname.includes('akses-ditolak'), { timeout: 10000 });
}

async function allowed(page, path) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const url = new URL(page.url());
  if (url.pathname.includes('akses-ditolak')) {
    throw new Error(`rute ${path} dialihkan ke akses-ditolak padahal seharusnya diizinkan`);
  }
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
try {
  // Purchasing: navigasi, larangan rute, dan alur impor UC-01 end-to-end.
  {
    const context = await browser.newContext();
    const page = await login(context, 'PURCHASING');
    await check('PURCHASING login + Beranda', async () => {
      await page.waitForSelector('a[href="/inbound/import-reference"]', { timeout: 10000 });
    });
    await check('PURCHASING melihat menu Metrik Supplier', async () => {
      await page.waitForSelector('a[href="/inbound/metrics"]', { timeout: 5000 });
    });
    await check('PURCHASING ditolak dari /inventory/import-stock', async () => {
      await denied(page, '/inventory/import-stock');
    });
    await check('PURCHASING UC-01 staging + validasi + preview + cancel', async () => {
      await page.goto(`${BASE}/inbound/import-reference`, { waitUntil: 'domcontentloaded' });
      await page.setInputFiles('#fixture-expected', fixture);
      await page.getByRole('button', { name: 'Simpan ke staging UJI' }).click();
      await page.getByText(/tersimpan di staging/i).waitFor({ timeout: 20000 });
      await page.getByRole('button', { name: 'Validasi dan baca preview' }).click();
      await page.getByText(/Hasil preview dibaca kembali/i).waitFor({ timeout: 20000 });
      page.once('dialog', (dialog) => dialog.accept());
      await page.getByRole('button', { name: 'Batalkan batch UJI' }).click();
      await page.getByText(/Batch UJI dibatalkan/i).waitFor({ timeout: 20000 });
    });
    await check('PURCHASING memuat Metrik Supplier', async () => {
      await allowed(page, '/inbound/metrics');
      await page.getByRole('heading', { name: /Metrik Supplier/i }).first().waitFor({ timeout: 10000 });
    });
    await context.close();
  }

  // Warehouse: metrik persediaan dan audit.
  {
    const context = await browser.newContext();
    const page = await login(context, 'WAREHOUSE');
    await check('WAREHOUSE diizinkan /audit', async () => {
      await allowed(page, '/audit');
      await page.getByRole('heading', { name: /Audit/i }).first().waitFor({ timeout: 10000 });
    });
    await check('WAREHOUSE memuat Metrik Persediaan', async () => {
      await allowed(page, '/inventory/metrics');
      await page.getByRole('heading', { name: /Metrik Persediaan/i }).first().waitFor({ timeout: 10000 });
    });
    await check('WAREHOUSE ditolak dari /inbound/import-reference', async () => {
      await denied(page, '/inbound/import-reference');
    });
    await context.close();
  }

  // Production: denied pada area gudang.
  {
    const context = await browser.newContext();
    const page = await login(context, 'PRODUCTION');
    await check('PRODUCTION ditolak dari /inventory/reconcile', async () => {
      await denied(page, '/inventory/reconcile');
    });
    await context.close();
  }

  // Management: denied pada impor dan audit.
  {
    const context = await browser.newContext();
    const page = await login(context, 'MANAGEMENT');
    await check('MANAGEMENT ditolak dari /inbound/import-reference', async () => {
      await denied(page, '/inbound/import-reference');
    });
    await check('MANAGEMENT ditolak dari /audit', async () => {
      await denied(page, '/audit');
    });
    await context.close();
  }
} finally {
  await browser.close();
}

const pass = results.filter((r) => r.status === 'PASS').length;
const fail = results.filter((r) => r.status === 'FAIL').length;
findings.consoleErrors = findings.consoleErrors.filter((e) => !e.text.includes('favicon'));
const summary = { base: BASE, pass, fail, results, findings };
writeFileSync('/tmp/siris-e2e-results.json', JSON.stringify(summary, null, 2));
console.log(`\nE2E: ${pass} PASS, ${fail} FAIL`);
console.log(
  `Diagnostics: console=${findings.consoleErrors.length}, pageerror=${findings.pageErrors.length}, failedReq=${findings.failedRequests.length}, http5xx=${findings.httpErrors.length}`,
);
if (fail > 0) process.exit(1);
