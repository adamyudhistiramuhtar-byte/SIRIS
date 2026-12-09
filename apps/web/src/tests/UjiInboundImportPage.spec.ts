import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import UjiInboundImportPage from '../pages/inbound/UjiInboundImportPage.vue';
import { apiClient } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';
import { router } from '../router';

const warehouseId = '10000000-0000-4000-8000-000000000001';
const mountPage = (kind?: 'EXPECTED' | 'COMMITMENT' | 'RECEIVING' | 'STOCK' | 'COUNT') =>
  mount(UjiInboundImportPage, { ...(kind ? { props: { kind } } : {}), global: { plugins: [router] } });

describe('UjiInboundImportPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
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
      audit_event_status: 'RECORDED' as const, commit_enabled: false as const,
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
      audit_event_status: 'RECORDED' as const, commit_enabled: false as const,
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
      audit_event_status: 'RECORDED' as const, commit_enabled: false as const,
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
});
