import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import InventoryMetricsPage from '../pages/inventory/InventoryMetricsPage.vue';
import { apiClient } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';

const warehouseId = '10000000-0000-4000-8000-000000000001';

describe('InventoryMetricsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStore.clearAccount();
  });

  it('memuat I-VAR UJI per run dari API', async () => {
    sessionStore.setAccount({
      accountId: 'uji-warehouse', displayName: 'Warehouse UJI', role: 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: {
      ok: true, metric_version: 'uji-i-var/proposed-0.1',
      runs: [{
        run_id: 'run-a', cutoff_id: 'cutoff-a', rule_version: 'uji-engine/proposed-0.1',
        items: [{ material_id: 'mat-002', i_var: '-5.000000' }],
        excluded: [{ material_id: 'mat-004', status: 'NOT_COUNTED' }],
        insufficient_data: false,
      }],
      data_status: 'UJI', contract_status: 'PROPOSED', source_status: 'UJI_FIXTURE',
      warehouse_id: warehouseId, open_decisions: ['D-06: latest run belum diputuskan.'],
    } } as never);

    const wrapper = mount(InventoryMetricsPage);
    await flushPromises();

    expect(get).toHaveBeenCalledWith('/inventory/metrics', expect.objectContaining({
      params: expect.objectContaining({ warehouse_id: warehouseId }), responseFormat: 'envelope',
    }));
    expect(wrapper.text()).toContain('-5.000000');
    expect(wrapper.text()).toContain('NOT_COUNTED');
    expect(wrapper.text()).toContain('D-06');
    expect(wrapper.text()).toContain('Filter periode belum tersedia');
    expect(wrapper.text()).toContain('I-EXACT');
  });

  it('menampilkan penolakan engine tanpa menampilkan angka', async () => {
    sessionStore.setAccount({
      accountId: 'uji-warehouse', displayName: 'Warehouse UJI', role: 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: {
      ok: false, code: 'INCONSISTENT_RUN_LINE', run_id: 'run-a',
      data_status: 'UJI', contract_status: 'PROPOSED', source_status: 'UJI_FIXTURE',
      warehouse_id: warehouseId, open_decisions: [],
    } } as never);

    const wrapper = mount(InventoryMetricsPage);
    await flushPromises();

    expect(wrapper.text()).toContain('INCONSISTENT_RUN_LINE');
    expect(wrapper.text()).toContain('Tidak ada angka yang ditampilkan');
  });
});
