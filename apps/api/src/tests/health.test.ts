import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';

describe('Health Endpoint Tests', () => {
  it('GET /health harus mengembalikan status 200 dan data health yang valid', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.service).toBe('SIRIS Backend API');
    expect(res.body.data.version).toBe('0.1.0');
    expect(typeof res.body.data.uptime_seconds).toBe('number');
    expect(res.body).toHaveProperty('meta');
    expect(res.body.meta).toHaveProperty('correlation_id');
    expect(res.headers['x-correlation-id']).toBe(res.body.meta.correlation_id);
  });

  it('GET /api/v1/health harus mengembalikan status 200 sesuai kontrak DOC-09', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.meta.correlation_id).toBeDefined();
  });

  it('Harus menghormati header X-Correlation-ID yang dikirimkan klien', async () => {
    const customCorrelationId = '90000000-0000-4000-8000-000000000001';
    const res = await request(app)
      .get('/health')
      .set('X-Correlation-ID', customCorrelationId);

    expect(res.status).toBe(200);
    expect(res.headers['x-correlation-id']).toBe(customCorrelationId);
    expect(res.body.meta.correlation_id).toBe(customCorrelationId);
  });

  it('mengganti correlation ID bukan UUID dengan ID server yang valid', async () => {
    const res = await request(app).get('/health').set('X-Correlation-ID', 'untrusted-id');
    expect(res.status).toBe(200);
    expect(res.headers['x-correlation-id']).toMatch(/^[0-9a-f-]{36}$/i);
    expect(res.body.meta.correlation_id).toBe(res.headers['x-correlation-id']);
    expect(res.headers['x-correlation-id']).not.toBe('untrusted-id');
  });

  it('menonaktifkan header X-Powered-By dan menyertakan security headers dasar', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
  });
});
