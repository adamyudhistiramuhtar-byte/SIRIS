import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';

const purchasingUji = { 'X-SIRIS-UJI-Role': 'PURCHASING', 'X-SIRIS-UJI-Mode': 'UJI' };
function testServer(state: 'enabled' | 'disabled' | 'production' = 'enabled') {
  return createApp({
    ujiWorkbenchEnabled: state !== 'disabled',
    nodeEnv: state === 'production' ? 'production' : 'development',
  });
}

describe('UJI workbench HTTP boundary and environment guard', () => {
  it('serves the synthetic EXPECTED dataset when UJI is explicitly enabled', async () => {
    const response = await request(testServer()).get('/api/v1/uji/workbench/UC-01').set(purchasingUji).expect(200);
    expect(response.body.data).toMatchObject({ ucId: 'UC-01', mode: 'UJI', rowCount: 2 });
    expect(response.body.data.rows[0].source_ref).toBe('UJI-IN-001');
  });

  it('does not expose the workbench when UJI is disabled', async () => {
    await request(testServer('disabled')).get('/api/v1/uji/workbench/UC-01').set(purchasingUji).expect(404);
  });

  it('keeps the workbench disabled in production even when the UJI flag is true', async () => {
    await request(testServer('production')).get('/api/v1/uji/workbench/UC-01').set(purchasingUji).expect(404);
  });

  it('returns forbidden for a valid but inaccessible simulated role', async () => {
    const response = await request(testServer()).get('/api/v1/uji/workbench/UC-01')
      .set({ 'X-SIRIS-UJI-Role': 'WAREHOUSE', 'X-SIRIS-UJI-Mode': 'UJI' }).expect(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects ACTUAL mode', async () => {
    const response = await request(testServer()).get('/api/v1/uji/workbench/UC-01')
      .set({ 'X-SIRIS-UJI-Role': 'PURCHASING', 'X-SIRIS-UJI-Mode': 'ACTUAL' }).expect(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('does not expose a public UC-16 screen', async () => {
    await request(testServer()).get('/api/v1/uji/workbench/UC-16').set(purchasingUji).expect(404);
  });

  it('runs an invalid scenario and returns a deterministic business issue', async () => {
    const response = await request(testServer()).post('/api/v1/uji/imports/expected/validate')
      .set(purchasingUji).send({ scenario: 'negative' }).expect(200);
    expect(response.body.data.status).toBe('INVALID');
    expect(response.body.data.issues.length).toBeGreaterThan(0);
    expect(response.body.data.structural_validation).toContain('NOT RUN');
  });

  it('rejects unknown and missing scenarios instead of silently using a valid fixture', async () => {
    await request(testServer()).post('/api/v1/uji/imports/expected/validate')
      .set(purchasingUji).send({ scenario: 'surprise' }).expect(400);
    await request(testServer()).post('/api/v1/uji/imports/expected/validate')
      .set(purchasingUji).send({}).expect(400);
  });

  it('restricts audit reset to a role with access to UC-15', async () => {
    const server = testServer();
    await request(server).post('/api/v1/uji/workbench/reset')
      .set({ 'X-SIRIS-UJI-Role': 'MANAGEMENT', 'X-SIRIS-UJI-Mode': 'UJI' })
      .send({ confirmation: 'RESET_UJI' }).expect(403);
    await request(server).post('/api/v1/uji/workbench/reset')
      .set({ 'X-SIRIS-UJI-Role': 'WAREHOUSE', 'X-SIRIS-UJI-Mode': 'UJI' })
      .send({ confirmation: 'RESET_UJI' }).expect(200);
  });
});
