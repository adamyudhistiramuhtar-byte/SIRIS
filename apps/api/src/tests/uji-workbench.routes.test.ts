import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../app.js';

const purchasingUji = { 'X-SIRIS-UJI-Role': 'PURCHASING', 'X-SIRIS-UJI-Mode': 'UJI' };

describe('UJI workbench HTTP boundary', () => {
  it('serves the synthetic EXPECTED dataset through the API envelope', async () => {
    const response = await request(app).get('/api/v1/uji/workbench/UC-01').set(purchasingUji).expect(200);
    expect(response.body.data).toMatchObject({ ucId: 'UC-01', mode: 'UJI', rowCount: 2 });
    expect(response.body.data.rows[0].source_ref).toBe('UJI-IN-001');
  });

  it('returns forbidden for an inaccessible simulated role', async () => {
    const response = await request(app).get('/api/v1/uji/workbench/UC-01')
      .set({ 'X-SIRIS-UJI-Role': 'WAREHOUSE', 'X-SIRIS-UJI-Mode': 'UJI' }).expect(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('runs an invalid scenario and returns a deterministic business issue', async () => {
    const response = await request(app).post('/api/v1/uji/imports/expected/validate')
      .set(purchasingUji).send({ scenario: 'negative' }).expect(200);
    expect(response.body.data.status).toBe('INVALID');
    expect(response.body.data.issues.length).toBeGreaterThan(0);
    expect(response.body.data.structural_validation).toContain('NOT RUN');
  });
});
