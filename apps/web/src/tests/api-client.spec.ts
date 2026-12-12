import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ApiClient, ApiClientError, setUnauthorizedHandler } from '../shared/api/client.js';

describe('ApiClient Unit Tests', () => {
  let client: ApiClient;

  beforeEach(() => {
    client = new ApiClient('/api/v1');
    vi.restoreAllMocks();
  });

  it('Harus berhasil memanggil GET dan mem-parse ApiResponse', async () => {
    const mockData = { status: 'ok', service: 'SIRIS API' };
    const mockResponse = {
      data: mockData,
      meta: { correlation_id: 'test-uuid-123' },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    });

    const res = await client.get<{ status: string; service: string }>('/health', { responseFormat: 'envelope' });

    expect(global.fetch).toHaveBeenCalledWith('/api/v1/health', expect.objectContaining({ method: 'GET' }));
    expect(res.data.status).toBe('ok');
    expect(res.meta?.correlation_id).toBe('test-uuid-123');
  });

  it('Harus melempar ApiClientError dengan correlation_id saat response gagal', async () => {
    const mockErrorPayload = {
      error: {
        code: 'NOT_FOUND',
        message: 'Data tidak ditemukan',
        correlation_id: 'err-correlation-999',
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => mockErrorPayload,
      headers: {
        get: () => 'err-correlation-999',
      },
    });

    await expect(client.get('/invalid-path')).rejects.toThrow(ApiClientError);

    try {
      await client.get('/invalid-path');
    } catch (err) {
      const apiErr = err as ApiClientError;
      expect(apiErr.statusCode).toBe(404);
      expect(apiErr.code).toBe('NOT_FOUND');
      expect(apiErr.correlationId).toBe('err-correlation-999');
      expect(apiErr.message).toBe('Data tidak ditemukan');
    }
  });

  it('memanggil handler sesi kedaluwarsa pada 401 non-autentikasi', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    global.fetch = vi.fn().mockResolvedValue({
      ok: false, status: 401,
      json: async () => ({ error: { code: 'UNAUTHORIZED', message: 'Sesi berakhir', correlation_id: 'c-401' } }),
      headers: { get: () => 'c-401' },
    });
    await expect(client.get('/imports')).rejects.toThrow(ApiClientError);
    expect(handler).toHaveBeenCalledTimes(1);
    setUnauthorizedHandler(null);
  });

  it('tidak memanggil handler pada 401 endpoint autentikasi', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    global.fetch = vi.fn().mockResolvedValue({
      ok: false, status: 401,
      json: async () => ({ error: { code: 'UNAUTHORIZED', message: 'Sesi berakhir', correlation_id: 'c-401' } }),
      headers: { get: () => 'c-401' },
    });
    await expect(client.get('/auth/session', { responseFormat: 'envelope' })).rejects.toThrow(ApiClientError);
    expect(handler).not.toHaveBeenCalled();
    setUnauthorizedHandler(null);
  });

  it('tidak memanggil handler pada 403', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    global.fetch = vi.fn().mockResolvedValue({
      ok: false, status: 403,
      json: async () => ({ error: { code: 'FORBIDDEN', message: 'Ditolak', correlation_id: 'c-403' } }),
      headers: { get: () => 'c-403' },
    });
    await expect(client.get('/imports')).rejects.toThrow(ApiClientError);
    expect(handler).not.toHaveBeenCalled();
    setUnauthorizedHandler(null);
  });
});
