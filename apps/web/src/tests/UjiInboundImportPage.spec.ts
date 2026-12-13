import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import UjiInboundImportPage from '../pages/inbound/UjiInboundImportPage.vue';
import { ApiClientError, apiClient } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';
import { router } from '../router';

const warehouseId = '10000000-0000-4000-8000-000000000001';
const mountPage = (kind?: 'EXPECTED' | 'COMMITMENT' | 'RECEIVING' | 'STOCK' | 'COUNT') =>
  mount(UjiInboundImportPage, { ...(kind ? { props: { kind } } : {}), global: { plugins: [router] } });

describe('UjiInboundImportPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    sessionStore.clearAccount();
  });

  it('memasang halaman UJI pada route UC-01 yang sebenarnya', () => {
    const route = router.getRoutes().find((item) => item.name === 'inbound-import-reference');
    expect(route?.path).toBe('/inbound/import-reference');
    expect(route?.components?.default).toBe(UjiInboundImportPage);
  });

  it.each([
    { kind: 'COMMITMENT' as const, source: 'UJI-commitment.csv', reference: 'UJI-SRC-COM-001' },
    { kind: 'RECEIVING' as const, source: 'UJI-receiving.csv', reference: 'UJI-SRC-RCV-001' },
    { kind: 'STOCK' as const, source: 'UJI-stock.csv', reference: 'UJI-SRC-STK-001', cutoff: '20000000-0000-4000-8000-000000000002' },
    { kind: 'COUNT' as const, source: 'UJI-count.csv', reference: 'UJI-SRC-CNT-001', cutoff: '20000000-0000-4000-8000-000000000002' },
  ])('mengirim metadata $kind sesuai fixture ke API staging bersama', async ({ kind, source, reference, cutoff }) => {
    sessionStore.setAccount({
      accountId: 'uji-actor', displayName: 'UJI', role: kind === 'COMMITMENT' ? 'PURCHASING' : 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: { batch_id: 'batch-uji', kind, warehouse_id: warehouseId, mode: 'UJI', status: 'STAGED', source_hash: 'b'.repeat(64), row_count: 1 },
    } as never);
    const wrapper = mountPage(kind);
    const metadata = { kind, mode: 'UJI', contract_version: 'proposed-0.1', source_name: source, source_reference: reference, ...(cutoff ? { cutoff_id: cutoff } : {}) };
    const fixtureText = JSON.stringify({ kind, contract_version: 'proposed-0.1', metadata, rows: [] });
    const fixture = new File([fixtureText], `${kind.toLowerCase()}.proposed-0.1.json`, { type: 'application/json' });
    Object.defineProperty(fixture, 'text', { value: async () => fixtureText });
    const input = wrapper.get('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: [fixture] });
    await input.trigger('change');
    await flushPromises();
    await wrapper.findAll('button')[0].trigger('click');
    await flushPromises();
    const form = post.mock.calls[0][1] as FormData;
    expect(JSON.parse(String(form.get('metadata')))).toMatchObject({ kind, warehouse_id: warehouseId, mode: 'UJI', source_name: source, source_reference: reference, ...(cutoff ? { cutoff_id: cutoff } : {}) });
  });

  it('stages an EXPECTED UJI fixture, validates it, then reads the persisted preview', async () => {
    sessionStore.setAccount({
      accountId: 'uji-actor',
      displayName: 'Purchasing UJI',
      role: 'PURCHASING',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }],
      activeWarehouseId: warehouseId,
      mode: 'UJI',
    });
    const staged = {
      batch_id: 'batch-uji-001', kind: 'EXPECTED' as const, warehouse_id: warehouseId,
      mode: 'UJI' as const, status: 'STAGED' as const, source_hash: 'a'.repeat(64), row_count: 1,
    };
    const preview = {
      batch_id: staged.batch_id, status: 'VALID' as const, status_contract_status: 'PROPOSED' as const,
      error_count: 0, warning_count: 0, row_count: 1, issues: [],
      normalized_rows: [{ row_number: 1, normalized: { source_ref: 'UJI-IN-001', expected_quantity: '1.25' } }],
      preview_expires_at: '2026-12-09T12:30:00.000Z', reference_revision_status: 'SOURCE REQUIRED' as const,
      audit_event_status: 'RECORDED' as const, fingerprint: 'f'.repeat(64), commit_enabled: false as const,
    };
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: staged } as never)
      .mockResolvedValueOnce({ data: preview } as never);
    const get = vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ data: { items: [{
        batch_id: 'batch-uji-001', kind: 'EXPECTED', warehouse_id: warehouseId, mode: 'UJI', status: 'STAGED',
        preview_state: null, row_count: 1, source_reference: 'UJI-SRC-EXP-001', created_at: '2026-12-09T00:00:00.000Z',
      }] } } as never)
      .mockResolvedValueOnce({ data: preview } as never);
    const wrapper = mountPage();
    const fixtureText = JSON.stringify({
      contract_version: 'proposed-0.1', kind: 'EXPECTED',
      metadata: { kind: 'EXPECTED', mode: 'UJI', contract_version: 'proposed-0.1', source_name: 'UJI-expected.csv', source_reference: 'UJI-SRC-EXP-001' },
      rows: [],
    });
    const fixture = new File([fixtureText], 'expected.proposed-0.1.json', { type: 'application/json' });
    Object.defineProperty(fixture, 'text', { value: async () => fixtureText });
    const input = wrapper.get('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: [fixture] });
    await input.trigger('change');
    await flushPromises();

    await wrapper.findAll('button')[0].trigger('click');
    await flushPromises();
    expect(post).toHaveBeenCalledTimes(1);
    const form = post.mock.calls[0][1] as FormData;
    expect(form.get('file')).toMatchObject({ name: fixture.name, type: 'application/json' });
    expect(JSON.parse(String(form.get('metadata')))).toMatchObject({
      kind: 'EXPECTED', warehouse_id: warehouseId, mode: 'UJI', contract_version: 'proposed-0.1',
    });
    expect(wrapper.text()).toContain('Batch UJI batch-uji-001 tersimpan di staging');

    await wrapper.findAll('button')[1].trigger('click');
    await flushPromises();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][0]).toBe('/imports/batch-uji-001/validation');
    expect(get).toHaveBeenNthCalledWith(1, '/imports', expect.objectContaining({
      params: { kind: 'EXPECTED', warehouse_id: warehouseId, limit: 20 }, responseFormat: 'envelope',
    }));
    expect(get).toHaveBeenNthCalledWith(2, '/imports/batch-uji-001/preview', { responseFormat: 'envelope' });
    expect(wrapper.text()).toContain('Riwayat batch impor UJI');
    expect(wrapper.text()).toContain('UJI-SRC-EXP-001');
    expect(wrapper.text()).toContain('Preview tersimpan');
    expect(wrapper.text()).toContain('RECORDED');
    expect(wrapper.text()).toContain('Commit: dinonaktifkan');
    expect(wrapper.text()).toContain('UJI-IN-001');
  });

  function stageContext() {
    sessionStore.setAccount({
      accountId: 'uji-actor',
      displayName: 'UJI',
      role: 'PURCHASING',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }],
      activeWarehouseId: warehouseId,
      mode: 'UJI',
    });
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { items: [] } } as never);
  }

  async function attachFixture(wrapper: ReturnType<typeof mountPage>) {
    const text = JSON.stringify({
      contract_version: 'proposed-0.1',
      kind: 'EXPECTED',
      metadata: { kind: 'EXPECTED', mode: 'UJI', contract_version: 'proposed-0.1', source_name: 'UJI-expected.csv', source_reference: 'UJI-SRC-EXP-001' },
      rows: [],
    });
    const fixture = new File([text], 'expected.proposed-0.1.json', { type: 'application/json' });
    Object.defineProperty(fixture, 'text', { value: async () => text });
    const input = wrapper.get('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: [fixture], configurable: true });
    await input.trigger('change');
    await flushPromises();
  }

  function stageButton(wrapper: ReturnType<typeof mountPage>) {
    const button = wrapper.findAll('button').find((item) => item.text().includes('Simpan ke staging'));
    expect(button).toBeTruthy();
    return button!;
  }

  function idempotencyKeyOf(post: { mock: { calls: unknown[][] } }, call: number): string | undefined {
    const options = post.mock.calls[call][2] as { headers?: Record<string, string> } | undefined;
    return options?.headers?.['Idempotency-Key'];
  }

  const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const staged = {
    batch_id: 'batch-uji-key', kind: 'EXPECTED', warehouse_id: warehouseId,
    mode: 'UJI', status: 'STAGED', source_hash: 'a'.repeat(64), row_count: 1,
  };

  it('memakai crypto.randomUUID dan menghasilkan kunci Idempotency-Key berformat UUID v4', async () => {
    stageContext();
    const randomUUID = vi.fn(() => '3f2504e0-4f89-41d3-9a0c-0305e82c3301');
    vi.stubGlobal('crypto', { randomUUID, getRandomValues: vi.fn() });
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: staged } as never);
    const wrapper = mountPage();
    await attachFixture(wrapper);

    await stageButton(wrapper).trigger('click');
    await flushPromises();

    expect(randomUUID).toHaveBeenCalledTimes(1);
    expect(idempotencyKeyOf(post, 0)).toBe('3f2504e0-4f89-41d3-9a0c-0305e82c3301');
    expect(idempotencyKeyOf(post, 0)).toMatch(uuidV4);
    wrapper.unmount();
  });

  it('fallback getRandomValues menghasilkan UUID v4 berformat 8-4-4-4-12', async () => {
    stageContext();
    const getRandomValues = vi.fn((bytes: Uint8Array) => {
      bytes.fill(0);
      return bytes;
    });
    vi.stubGlobal('crypto', { getRandomValues });
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: staged } as never);
    const wrapper = mountPage();
    await attachFixture(wrapper);

    await stageButton(wrapper).trigger('click');
    await flushPromises();

    expect(getRandomValues).toHaveBeenCalledTimes(1);
    expect(idempotencyKeyOf(post, 0)).toBe('00000000-0000-4000-8000-000000000000');
    expect(idempotencyKeyOf(post, 0)).toMatch(uuidV4);
    wrapper.unmount();
  });

  it('mengirim commit dengan fingerprint preview dan menyetujui peringatan', async () => {
    stageContext();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const stagedCommit = {
      batch_id: 'batch-uji-commit', kind: 'EXPECTED' as const, warehouse_id: warehouseId,
      mode: 'UJI' as const, status: 'STAGED' as const, source_hash: 'a'.repeat(64), row_count: 1,
    };
    const preview = {
      batch_id: stagedCommit.batch_id, status: 'VALID' as const, status_contract_status: 'PROPOSED' as const,
      error_count: 0, warning_count: 1, row_count: 1,
      issues: [{ id: 'W-1', code: 'WARNING_UJI', severity: 'WARNING' as const, message: 'Periksa nilai.' }],
      normalized_rows: [{ row_number: 1, normalized: { source_ref: 'UJI-IN-001' } }],
      preview_expires_at: '2026-12-09T12:30:00.000Z', reference_revision_status: 'SOURCE REQUIRED' as const,
      audit_event_status: 'RECORDED' as const, fingerprint: 'a'.repeat(64), commit_enabled: true,
    };
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: stagedCommit } as never)
      .mockResolvedValueOnce({ data: preview } as never)
      .mockResolvedValueOnce({ data: { batch_id: stagedCommit.batch_id, state: 'COMMITTED', committed_count: 1 } } as never);
    vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ data: { items: [] } } as never)
      .mockResolvedValueOnce({ data: preview } as never);
    const wrapper = mountPage();
    await attachFixture(wrapper);
    await stageButton(wrapper).trigger('click');
    await flushPromises();
    await wrapper.findAll('button').find((item) => item.text().includes('Validasi dan baca preview'))!.trigger('click');
    await flushPromises();

    const commitButton = wrapper.findAll('button').find((item) => item.text().includes('Commit batch UJI'));
    expect(commitButton).toBeTruthy();
    await commitButton!.trigger('click');
    await flushPromises();

    expect(post).toHaveBeenNthCalledWith(3, '/imports/batch-uji-commit/commit', {
      preview_fingerprint: 'a'.repeat(64),
      acknowledged_warnings: ['W-1'],
    }, expect.objectContaining({ responseFormat: 'envelope' }));
    expect(idempotencyKeyOf(post, 2)).toMatch(uuidV4);
    expect(wrapper.text()).toContain('COMMITTED');
    wrapper.unmount();
  });

  it('retry memakai ulang kunci yang sama untuk submission logis yang sama', async () => {
    stageContext();
    const getRandomValues = vi.fn((bytes: Uint8Array) => {
      bytes.fill(0);
      return bytes;
    });
    vi.stubGlobal('crypto', { getRandomValues });
    const post = vi.spyOn(apiClient, 'post')
      .mockRejectedValueOnce(new Error('jaringan'))
      .mockResolvedValueOnce({ data: staged } as never);
    const wrapper = mountPage();
    await attachFixture(wrapper);

    await stageButton(wrapper).trigger('click');
    await flushPromises();
    await stageButton(wrapper).trigger('click');
    await flushPromises();

    expect(post).toHaveBeenCalledTimes(2);
    expect(getRandomValues).toHaveBeenCalledTimes(1);
    expect(idempotencyKeyOf(post, 1)).toBe(idempotencyKeyOf(post, 0));
    expect(idempotencyKeyOf(post, 1)).toMatch(uuidV4);
    wrapper.unmount();
  });

  it('submission baru setelah reset mendapat kunci UUID v4 yang berbeda', async () => {
    stageContext();
    const randomUUID = vi.fn()
      .mockReturnValueOnce('3f2504e0-4f89-41d3-9a0c-0305e82c3301')
      .mockReturnValueOnce('8c32f1a4-2b7d-4c9e-b3f6-0a1d5e7c9b42');
    vi.stubGlobal('crypto', { randomUUID });
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: staged } as never);
    const wrapper = mountPage();
    await attachFixture(wrapper);

    await stageButton(wrapper).trigger('click');
    await flushPromises();
    await wrapper.findAll('button').find((item) => item.text().includes('Impor batch baru'))!.trigger('click');
    await flushPromises();
    await attachFixture(wrapper);
    await stageButton(wrapper).trigger('click');
    await flushPromises();

    expect(randomUUID).toHaveBeenCalledTimes(2);
    expect(idempotencyKeyOf(post, 0)).toBe('3f2504e0-4f89-41d3-9a0c-0305e82c3301');
    expect(idempotencyKeyOf(post, 1)).toBe('8c32f1a4-2b7d-4c9e-b3f6-0a1d5e7c9b42');
    expect(idempotencyKeyOf(post, 1)).not.toBe(idempotencyKeyOf(post, 0));
    expect(idempotencyKeyOf(post, 1)).toMatch(uuidV4);
    wrapper.unmount();
  });

  it('membatalkan staging melalui API dan menampilkan hasil tanpa success palsu', async () => {
    sessionStore.setAccount({
      accountId: 'uji-actor', displayName: 'Purchasing UJI', role: 'PURCHASING',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const staged = {
      batch_id: 'batch-uji-cancel', kind: 'EXPECTED' as const, warehouse_id: warehouseId,
      mode: 'UJI' as const, status: 'STAGED' as const, source_hash: 'c'.repeat(64), row_count: 1,
    };
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: { items: [] } } as never);
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: staged } as never)
      .mockResolvedValueOnce({ data: { batch_id: staged.batch_id, state: 'CANCELLED' } } as never);
    const wrapper = mountPage();
    const fixtureText = JSON.stringify({
      contract_version: 'proposed-0.1', kind: 'EXPECTED',
      metadata: { kind: 'EXPECTED', mode: 'UJI', contract_version: 'proposed-0.1', source_name: 'UJI-expected.csv', source_reference: 'UJI-SRC-EXP-001' },
      rows: [],
    });
    const fixture = new File([fixtureText], 'expected.proposed-0.1.json', { type: 'application/json' });
    Object.defineProperty(fixture, 'text', { value: async () => fixtureText });
    const input = wrapper.get('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: [fixture] });
    await input.trigger('change');
    await flushPromises();
    await wrapper.findAll('button')[0].trigger('click');
    await flushPromises();
    await wrapper.findAll('button').find((button) => button.text().includes('Batalkan batch UJI'))?.trigger('click');
    await flushPromises();
    expect(post.mock.calls[1]?.[0]).toBe('/imports/batch-uji-cancel/cancellation');
    expect(wrapper.text()).toContain('Batch CANCELLED');
    expect(wrapper.text()).toContain('Batch UJI dibatalkan');
    expect(wrapper.findAll('button').find((button) => button.text().includes('Batalkan batch UJI'))).toBeUndefined();
  });

  it('melanjutkan batch tersimpan dari riwayat dan membaca ulang preview', async () => {
    sessionStore.setAccount({
      accountId: 'uji-actor', displayName: 'Purchasing UJI', role: 'PURCHASING',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const preview = {
      batch_id: 'batch-resume', status: 'VALID' as const, status_contract_status: 'PROPOSED' as const,
      error_count: 0, warning_count: 0, row_count: 2, issues: [],
      normalized_rows: [{ row_number: 1, normalized: { source_ref: 'UJI-RESUME-001' } }],
      preview_expires_at: '2026-12-09T12:30:00.000Z', reference_revision_status: 'SOURCE REQUIRED' as const,
      audit_event_status: 'RECORDED' as const, fingerprint: 'f'.repeat(64), commit_enabled: false as const,
    };
    const get = vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ data: { items: [{
        batch_id: 'batch-resume', kind: 'EXPECTED', warehouse_id: warehouseId, mode: 'UJI', status: 'PREVIEW_READY',
        preview_state: 'VALID', row_count: 2, source_reference: 'UJI-SRC-RESUME', created_at: '2026-12-09T00:00:00.000Z',
      }] } } as never)
      .mockResolvedValueOnce({ data: preview } as never);
    const wrapper = mountPage();
    const loadHistoryButton = wrapper.findAll('button').find((button) => button.text().includes('Muat riwayat batch'));
    expect(loadHistoryButton).toBeDefined();
    await loadHistoryButton?.trigger('click');
    await flushPromises();
    const resumeButton = wrapper.findAll('button').find((button) => button.text().includes('Buka preview'));
    expect(resumeButton).toBeDefined();
    await resumeButton?.trigger('click');
    await flushPromises();
    expect(get).toHaveBeenNthCalledWith(1, '/imports', expect.objectContaining({
      params: { kind: 'EXPECTED', warehouse_id: warehouseId, limit: 20 }, responseFormat: 'envelope',
    }));
    expect(get).toHaveBeenNthCalledWith(2, '/imports/batch-resume/preview', { responseFormat: 'envelope' });
    expect(wrapper.text()).toContain('Preview tersimpan batch batch-resume');
    expect(wrapper.text()).toContain('UJI-RESUME-001');
  });

  it('menampilkan StockBalancePreview untuk preview STOCK dengan cutoff dari batch', async () => {
    sessionStore.setAccount({
      accountId: 'uji-wh', displayName: 'Warehouse UJI', role: 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const cutoffId = '20000000-0000-4000-8000-000000000002';
    const staged = {
      batch_id: 'batch-stock-001', kind: 'STOCK' as const, warehouse_id: warehouseId,
      mode: 'UJI' as const, status: 'STAGED' as const, source_hash: 'd'.repeat(64), row_count: 1,
    };
    const preview = {
      batch_id: staged.batch_id, kind: 'STOCK' as const, warehouse_id: warehouseId, mode: 'UJI' as const,
      cutoff_id: cutoffId, status: 'VALID' as const, status_contract_status: 'PROPOSED' as const,
      error_count: 0, warning_count: 0, row_count: 1, issues: [],
      normalized_rows: [{ row_number: 1, normalized: { material_code: 'UJI-MAT-01', uom: 'KG', system_quantity: '10.000000' } }],
      preview_expires_at: '2026-12-09T12:30:00.000Z', reference_revision_status: 'SOURCE REQUIRED' as const,
      audit_event_status: 'RECORDED' as const, fingerprint: 'f'.repeat(64), commit_enabled: false as const,
    };
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { items: [] } } as never);
    vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: staged } as never)
      .mockResolvedValueOnce({ data: preview } as never);
    const get = vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ data: { items: [] } } as never)
      .mockResolvedValueOnce({ data: preview } as never);
    const wrapper = mountPage('STOCK');
    const fixtureText = JSON.stringify({
      contract_version: 'proposed-0.1', kind: 'STOCK',
      metadata: { kind: 'STOCK', mode: 'UJI', contract_version: 'proposed-0.1', source_name: 'UJI-stock.csv', source_reference: 'UJI-SRC-STK-001', cutoff_id: cutoffId },
      rows: [],
    });
    const fixture = new File([fixtureText], 'stock.proposed-0.1.json', { type: 'application/json' });
    Object.defineProperty(fixture, 'text', { value: async () => fixtureText });
    const input = wrapper.get('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: [fixture] });
    await input.trigger('change');
    await flushPromises();
    await wrapper.findAll('button')[0].trigger('click');
    await flushPromises();
    await wrapper.findAll('button')[1].trigger('click');
    await flushPromises();
    expect(get).toHaveBeenNthCalledWith(2, '/imports/batch-stock-001/preview', { responseFormat: 'envelope' });
    expect(wrapper.text()).toContain('Preview saldo stok tersimpan');
    expect(wrapper.text()).toContain('UJI-MAT-01');
    expect(wrapper.text()).toContain('10');
    expect(wrapper.text()).toContain('Saldo sistem');
  });

  function purchasingSession() {
    sessionStore.setAccount({
      accountId: 'uji-actor', displayName: 'Purchasing UJI', role: 'PURCHASING',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
  }

  function warehouseSession() {
    sessionStore.setAccount({
      accountId: 'uji-wh', displayName: 'Warehouse UJI', role: 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
  }

  function commitPreview(batchId: string) {
    return {
      batch_id: batchId, status: 'VALID' as const, status_contract_status: 'PROPOSED' as const,
      error_count: 0, warning_count: 0, row_count: 1, issues: [],
      normalized_rows: [{ row_number: 1, normalized: { source_ref: 'UJI-COMMIT' } }],
      preview_expires_at: '2026-12-30T12:30:00.000Z', reference_revision_status: 'SOURCE REQUIRED' as const,
      audit_event_status: 'RECORDED' as const, fingerprint: 'a'.repeat(64), commit_enabled: true,
    };
  }

  function recoveryAssessment(outcome: string, allowed: string[]) {
    return {
      outcome, batch_id: 'batch-uji-recovery', stable_batch_uuid: 'batch-uji-recovery',
      source_hash: 'a'.repeat(64), idempotency_key: null, allowed_actions: allowed,
      retry_mutation: false, reason: 'Penilaian pemulihan UJI.',
    };
  }

  async function mountCommittedPreview() {
    const staged = {
      batch_id: 'batch-uji-commit-2', kind: 'EXPECTED' as const, warehouse_id: warehouseId,
      mode: 'UJI' as const, status: 'STAGED' as const, source_hash: 'a'.repeat(64), row_count: 1,
    };
    const preview = commitPreview(staged.batch_id);
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: staged } as never)
      .mockResolvedValueOnce({ data: preview } as never);
    vi.spyOn(apiClient, 'get').mockImplementation(((path: string) => {
      if (path === '/imports') return Promise.resolve({ data: { items: [] } });
      if (path.endsWith('/preview')) return Promise.resolve({ data: preview });
      return Promise.reject(new Error(`unexpected ${path}`));
    }) as never);
    const wrapper = mountPage();
    await attachFixture(wrapper);
    await stageButton(wrapper).trigger('click');
    await flushPromises();
    await wrapper.findAll('button').find((item) => item.text().includes('Validasi dan baca preview'))!.trigger('click');
    await flushPromises();
    return { wrapper, post, staged };
  }

  it('menonaktifkan tombol commit setelah commit berhasil (status COMMITTED)', async () => {
    purchasingSession();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { wrapper, post, staged } = await mountCommittedPreview();
    post.mockResolvedValueOnce({ data: { batch_id: staged.batch_id, state: 'COMMITTED', committed_count: 1 } } as never);

    const commitButton = wrapper.findAll('button').find((item) => item.text().includes('Commit batch UJI'));
    expect(commitButton).toBeTruthy();
    await commitButton!.trigger('click');
    await flushPromises();

    expect(post).toHaveBeenCalledTimes(3);
    expect(wrapper.text()).toContain('COMMITTED');
    expect(wrapper.text()).not.toContain('Commit: tersedia');
    expect(wrapper.text()).toContain('Commit: selesai (COMMITTED)');
    expect(wrapper.findAll('button').find((item) => item.text().includes('Commit batch UJI'))).toBeUndefined();
    wrapper.unmount();
  });

  it('memakai ulang Idempotency-Key commit yang sama untuk retry kombinasi batch dan fingerprint yang sama', async () => {
    purchasingSession();
    let counter = 0;
    const randomUUID = vi.fn(() => {
      counter += 1;
      return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`;
    });
    vi.stubGlobal('crypto', { randomUUID });
    const { wrapper, post, staged } = await mountCommittedPreview();
    const unknown = new ApiClientError(0, { code: 'UNKNOWN_OUTCOME', message: 'Hasil mutasi tidak diketahui.', correlation_id: 'test' }, 'unknown');
    post
      .mockRejectedValueOnce(unknown)
      .mockResolvedValueOnce({ data: { batch_id: staged.batch_id, state: 'COMMITTED', committed_count: 1 } } as never);

    await wrapper.findAll('button').find((item) => item.text().includes('Commit batch UJI'))!.trigger('click');
    await flushPromises();
    expect(wrapper.findAll('button').find((item) => item.text().includes('Commit batch UJI'))).toBeTruthy();
    await wrapper.findAll('button').find((item) => item.text().includes('Commit batch UJI'))!.trigger('click');
    await flushPromises();

    expect(post).toHaveBeenCalledTimes(4);
    expect(idempotencyKeyOf(post, 2)).toBe(idempotencyKeyOf(post, 3));
    expect(idempotencyKeyOf(post, 2)).toMatch(uuidV4);
    expect(randomUUID).toHaveBeenCalledTimes(2);
    expect(wrapper.text()).toContain('COMMITTED');
    wrapper.unmount();
  });

  it('memuat ulang status aktual dan menonaktifkan commit ketika outcome tidak diketahui tetapi batch sudah COMMITTED', async () => {
    purchasingSession();
    vi.spyOn(apiClient, 'get').mockImplementation(((path: string) => {
      if (path === '/imports') return Promise.resolve({ data: { items: [] } });
      if (path.endsWith('/preview')) return Promise.resolve({ data: commitPreview('batch-uji-commit-2') });
      if (path.endsWith('/recovery')) return Promise.resolve({ data: recoveryAssessment('COMMITTED', []) });
      return Promise.reject(new Error(`unexpected ${path}`));
    }) as never);
    const staged = {
      batch_id: 'batch-uji-commit-2', kind: 'EXPECTED' as const, warehouse_id: warehouseId,
      mode: 'UJI' as const, status: 'STAGED' as const, source_hash: 'a'.repeat(64), row_count: 1,
    };
    const preview = commitPreview(staged.batch_id);
    const unknown = new ApiClientError(0, { code: 'UNKNOWN_OUTCOME', message: 'Hasil mutasi tidak diketahui.', correlation_id: 'test' }, 'unknown');
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: staged } as never)
      .mockResolvedValueOnce({ data: preview } as never)
      .mockRejectedValueOnce(unknown);
    const wrapper = mountPage();
    await attachFixture(wrapper);
    await stageButton(wrapper).trigger('click');
    await flushPromises();
    await wrapper.findAll('button').find((item) => item.text().includes('Validasi dan baca preview'))!.trigger('click');
    await flushPromises();
    await wrapper.findAll('button').find((item) => item.text().includes('Commit batch UJI'))!.trigger('click');
    await flushPromises();

    expect(post).toHaveBeenCalledTimes(3);
    expect(wrapper.text()).toContain('terkonfirmasi dari status aktual server');
    expect(wrapper.findAll('button').find((item) => item.text().includes('Commit batch UJI'))).toBeUndefined();
    wrapper.unmount();
  });

  it('mengirim metadata CSV untuk berkas tabular EXPECTED tanpa cutoff', async () => {
    purchasingSession();
    const staged = {
      batch_id: 'batch-csv-uji', kind: 'EXPECTED' as const, warehouse_id: warehouseId,
      mode: 'UJI' as const, status: 'STAGED' as const, source_hash: 'a'.repeat(64), row_count: 1,
    };
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: staged } as never);
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { items: [] } } as never);
    const wrapper = mountPage();
    const csv = new File(['source_ref,quantity\nUJI-1,1'], 'UJI-expected.csv', { type: 'text/csv' });
    const input = wrapper.get('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: [csv], configurable: true });
    await input.trigger('change');
    await flushPromises();

    await stageButton(wrapper).trigger('click');
    await flushPromises();

    const form = post.mock.calls[0][1] as FormData;
    expect(JSON.parse(String(form.get('metadata')))).toMatchObject({
      kind: 'EXPECTED', mode: 'UJI', contract_version: 'proposed-0.1',
      source_name: 'UJI-expected.csv', source_reference: 'UJI-expected',
    });
    wrapper.unmount();
  });

  it('menahan galat cutoff XLSX STOCK sebelum diisi lalu menerima UUID cutoff valid', async () => {
    warehouseSession();
    const staged = {
      batch_id: 'batch-xlsx-stock', kind: 'STOCK' as const, warehouse_id: warehouseId,
      mode: 'UJI' as const, status: 'STAGED' as const, source_hash: 'a'.repeat(64), row_count: 1,
    };
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: staged } as never);
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { items: [] } } as never);
    const wrapper = mountPage('STOCK');
    const xlsx = new File(['uji'], 'UJI-stock.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const input = wrapper.get('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: [xlsx], configurable: true });
    await input.trigger('change');
    await flushPromises();
    expect(wrapper.text()).not.toContain('UUID cutoff UJI yang valid');

    const textInputs = wrapper.findAll('input[type="text"]');
    expect(textInputs.length).toBe(3);
    await textInputs[2].setValue('bukan-uuid');
    await flushPromises();
    expect(wrapper.text()).toContain('UUID cutoff UJI yang valid');
    expect(stageButton(wrapper).attributes('disabled')).toBeDefined();
    await stageButton(wrapper).trigger('click');
    await flushPromises();
    expect(post).not.toHaveBeenCalled();

    await textInputs[2].setValue('20000000-0000-4000-8000-000000000002');
    await flushPromises();
    await stageButton(wrapper).trigger('click');
    await flushPromises();

    const form = post.mock.calls[0][1] as FormData;
    expect(JSON.parse(String(form.get('metadata')))).toMatchObject({
      kind: 'STOCK', cutoff_id: '20000000-0000-4000-8000-000000000002',
    });
    wrapper.unmount();
  });

  it('menampilkan status UNKNOWN tanpa mengulang mutasi dan tanpa aksi REVALIDATE', async () => {
    purchasingSession();
    const staged = {
      batch_id: 'batch-recovery-unknown', kind: 'EXPECTED' as const, warehouse_id: warehouseId,
      mode: 'UJI' as const, status: 'STAGED' as const, source_hash: 'a'.repeat(64), row_count: 1,
    };
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: staged } as never);
    vi.spyOn(apiClient, 'get').mockImplementation(((path: string) => {
      if (path === '/imports') return Promise.resolve({ data: { items: [] } });
      if (path.endsWith('/recovery')) return Promise.resolve({ data: recoveryAssessment('UNKNOWN', ['QUERY_STATUS']) });
      return Promise.reject(new Error(`unexpected ${path}`));
    }) as never);
    const wrapper = mountPage();
    await attachFixture(wrapper);
    await stageButton(wrapper).trigger('click');
    await flushPromises();

    await wrapper.findAll('button').find((item) => item.text().includes('Periksa pemulihan'))!.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Hasil mutasi sebelumnya belum dipastikan');
    expect(wrapper.findAll('button').find((item) => item.text().includes('Pulihkan dengan validasi ulang'))).toBeUndefined();
    expect(post).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it('menampilkan aksi pulihkan validasi ulang hanya ketika allowed_actions memuatnya', async () => {
    purchasingSession();
    const staged = {
      batch_id: 'batch-recovery-expired', kind: 'EXPECTED' as const, warehouse_id: warehouseId,
      mode: 'UJI' as const, status: 'STAGED' as const, source_hash: 'a'.repeat(64), row_count: 1,
    };
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: staged } as never);
    vi.spyOn(apiClient, 'get').mockImplementation(((path: string) => {
      if (path === '/imports') return Promise.resolve({ data: { items: [] } });
      if (path.endsWith('/recovery')) return Promise.resolve({ data: recoveryAssessment('EXPIRED', ['REVALIDATE']) });
      return Promise.reject(new Error(`unexpected ${path}`));
    }) as never);
    const wrapper = mountPage();
    await attachFixture(wrapper);
    await stageButton(wrapper).trigger('click');
    await flushPromises();

    await wrapper.findAll('button').find((item) => item.text().includes('Periksa pemulihan'))!.trigger('click');
    await flushPromises();

    expect(wrapper.findAll('button').find((item) => item.text().includes('Pulihkan dengan validasi ulang'))).toBeTruthy();
    wrapper.unmount();
  });

  it('membuang respons riwayat lama setelah permintaan riwayat baru dimulai', async () => {
    purchasingSession();
    let resolveHistory: (value: unknown) => void = () => undefined;
    const pendingHistory = new Promise((resolve) => { resolveHistory = resolve; });
    vi.spyOn(apiClient, 'get').mockImplementation(((path: string) => {
      if (path === '/imports') return pendingHistory as never;
      return Promise.resolve({ data: { items: [] } });
    }) as never);
    const wrapper = mountPage();
    await wrapper.findAll('button').find((item) => item.text().includes('Muat riwayat batch'))!.trigger('click');
    await flushPromises();

    const text = JSON.stringify({
      contract_version: 'proposed-0.1', kind: 'EXPECTED',
      metadata: { kind: 'EXPECTED', mode: 'UJI', contract_version: 'proposed-0.1', source_name: 'UJI-expected.csv', source_reference: 'UJI-SRC-EXP-001' },
      rows: [],
    });
    const fixture = new File([text], 'expected.proposed-0.1.json', { type: 'application/json' });
    Object.defineProperty(fixture, 'text', { value: async () => text });
    const input = wrapper.get('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: [fixture], configurable: true });
    await input.trigger('change');
    await flushPromises();

    resolveHistory({ data: { items: [{
      batch_id: 'batch-lama', kind: 'EXPECTED', warehouse_id: warehouseId, mode: 'UJI', status: 'STAGED',
      preview_state: null, row_count: 1, source_reference: 'UJI-LAMA', created_at: '2026-12-09T00:00:00.000Z',
    }] } });
    await flushPromises();

    expect(wrapper.text()).not.toContain('UJI-LAMA');
    wrapper.unmount();
  });
});
