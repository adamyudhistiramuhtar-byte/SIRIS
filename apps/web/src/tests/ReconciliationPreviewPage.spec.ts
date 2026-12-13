import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import ReconciliationPreviewPage from '../pages/inventory/ReconciliationPreviewPage.vue';
import { apiClient } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';

const warehouseId = '10000000-0000-4000-8000-000000000001';

describe('ReconciliationPreviewPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStore.clearAccount();
  });

  it('menjalankan rekonsiliasi on-demand dan menampilkan baris hasil', async () => {
    sessionStore.setAccount({
      accountId: 'uji-warehouse', displayName: 'Warehouse UJI', role: 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: {
      ok: true, rule_version: 'uji-engine/proposed-0.1',
      lines: [{
        material_id: 'mat-01', status: 'DISCREPANCY', variance: '-10.000000',
        system_quantity: '10.000000', physical_quantity: '0.000000', stock_uom: 'KG', count_uom: 'KG',
      }],
      data_status: 'UJI', contract_status: 'PROPOSED', source_status: 'UJI_FIXTURE',
      warehouse_id: warehouseId, cutoff_id: 'cutoff-1', open_decisions: ['D-06: latest run belum diputuskan.'],
    } } as never);

    const wrapper = mount(ReconciliationPreviewPage);
    expect(get).not.toHaveBeenCalled();
    await wrapper.find('button').trigger('click');
    await flushPromises();

    expect(get).toHaveBeenCalledWith('/inventory/reconciliation', expect.objectContaining({
      params: expect.objectContaining({ warehouse_id: warehouseId }), responseFormat: 'envelope',
    }));
    expect(wrapper.text()).toContain('DISCREPANCY');
    expect(wrapper.text()).toContain('-10.000000');
    expect(wrapper.text()).toContain('D-06');
  });

  it('menampilkan penolakan engine tanpa menampilkan angka', async () => {
    sessionStore.setAccount({
      accountId: 'uji-warehouse', displayName: 'Warehouse UJI', role: 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: {
      ok: false, code: 'AMBIGUOUS_PAIR', material_id: 'mat-01',
      data_status: 'UJI', contract_status: 'PROPOSED', source_status: 'UJI_FIXTURE',
      warehouse_id: warehouseId, cutoff_id: 'cutoff-1', open_decisions: [],
    } } as never);

    const wrapper = mount(ReconciliationPreviewPage);
    await wrapper.find('button').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('AMBIGUOUS_PAIR');
    expect(wrapper.text()).toContain('Tidak ada angka yang ditampilkan');
  });
  it('memuat opsi, menyimpan run, dan menampilkan riwayat tersimpan', async () => {
    sessionStore.setAccount({
      accountId: 'uji-warehouse', displayName: 'Warehouse UJI', role: 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const snapshotId = '20000000-0000-4000-8000-000000000001';
    const countId = '30000000-0000-4000-8000-000000000001';
    const runId = '40000000-0000-4000-8000-000000000001';
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/inventory/snapshots') return { data: { items: [{ id: snapshotId, cutoff_id: 'cutoff-1', created_at: new Date().toISOString() }] } } as never;
      if (path === '/inventory/count-sessions') return { data: { items: [{ id: countId, cutoff_id: 'cutoff-1', line_count: 2, created_at: new Date().toISOString() }] } } as never;
      if (path === '/inventory/reconciliations') return { data: { items: [{
        id: runId, stock_snapshot_id: snapshotId, count_session_id: countId,
        rule_version: 'uji-engine/proposed-0.1', created_at: new Date().toISOString(),
      }] } } as never;
      return { data: {
        run_id: runId, stock_snapshot_id: snapshotId, count_session_id: countId,
        rule_version: 'uji-engine/proposed-0.1', created_at: new Date().toISOString(),
        lines: [{ material_id: 'mat-01', status: 'DISCREPANCY', variance: '-10.000000' }],
      } } as never;
    });
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { run_id: runId } } as never);

    const wrapper = mount(ReconciliationPreviewPage);
    const loadOptionsButton = wrapper.findAll('button').find((button) => button.text().includes('Muat snapshot dan sesi hitung'));
    await loadOptionsButton?.trigger('click');
    await flushPromises();
    const createButton = wrapper.findAll('button').find((button) => button.text().includes('Jalankan dan simpan rekonsiliasi'));
    await createButton?.trigger('click');
    await flushPromises();

    expect(post).toHaveBeenCalledWith('/inventory/reconciliations', {
      stock_snapshot_id: snapshotId, count_session_id: countId,
    }, expect.objectContaining({
      headers: expect.objectContaining({ 'Idempotency-Key': expect.any(String) }),
      responseFormat: 'envelope',
    }));
    expect(wrapper.text()).toContain('tersimpan');
    expect(wrapper.text()).toContain(runId);
  });
  it('retry setelah gagal memakai Idempotency-Key yang sama, dan eksekusi berikutnya memakai kunci baru', async () => {
    sessionStore.setAccount({
      accountId: 'uji-warehouse', displayName: 'Warehouse UJI', role: 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const snapshotId = '20000000-0000-4000-8000-000000000001';
    const countId = '30000000-0000-4000-8000-000000000001';
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/inventory/snapshots') return { data: { items: [{ id: snapshotId, cutoff_id: 'cutoff-1', created_at: new Date().toISOString() }] } } as never;
      if (path === '/inventory/count-sessions') return { data: { items: [{ id: countId, cutoff_id: 'cutoff-1', line_count: 2, created_at: new Date().toISOString() }] } } as never;
      return { data: { items: [] } } as never;
    });
    const post = vi.spyOn(apiClient, 'post')
      .mockRejectedValueOnce(new Error('jaringan'))
      .mockResolvedValue({ data: { run_id: '40000000-0000-4000-8000-000000000001' } } as never);
    const keyOf = (call: number) => (post.mock.calls[call][2] as { headers: Record<string, string> }).headers['Idempotency-Key'];

    const wrapper = mount(ReconciliationPreviewPage);
    await wrapper.findAll('button').find((button) => button.text().includes('Muat snapshot dan sesi hitung'))?.trigger('click');
    await flushPromises();
    const run = () => wrapper.findAll('button').find((button) => button.text().includes('Jalankan dan simpan rekonsiliasi'))!.trigger('click');
    await run();
    await flushPromises();
    await run();
    await flushPromises();
    await run();
    await flushPromises();

    expect(post).toHaveBeenCalledTimes(3);
    expect(keyOf(1)).toBe(keyOf(0));
    expect(keyOf(2)).not.toBe(keyOf(1));
  });
});
