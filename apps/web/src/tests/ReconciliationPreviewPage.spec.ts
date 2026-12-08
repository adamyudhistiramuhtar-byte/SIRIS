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
});
