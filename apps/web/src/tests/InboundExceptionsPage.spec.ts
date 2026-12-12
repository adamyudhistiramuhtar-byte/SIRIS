import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import InboundExceptionsPage from '../pages/inbound/InboundExceptionsPage.vue';
import { apiClient } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';

const warehouseId = '10000000-0000-4000-8000-000000000001';

describe('InboundExceptionsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStore.clearAccount();
  });

  it('memuat exception final dan overdue terbuka dari API-06', async () => {
    sessionStore.setAccount({
      accountId: 'uji-purchasing', displayName: 'Purchasing UJI', role: 'PURCHASING',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: {
      items: [{ inbound_id: 'in-01', is_final: true, final_exceptions: ['delivery delay'], open_overdue: false }],
      summary: {
        total: 1, final: 1, open: 0,
        delivery_delay: ['in-01'], quantity_mismatch: [], open_overdue: [],
      },
      as_of: '2026-12-12', warehouse_id: warehouseId,
      data_status: 'UJI', contract_status: 'PROPOSED', open_decisions: ['OD-06 masih OPEN.'],
    } } as never);

    const wrapper = mount(InboundExceptionsPage);
    await flushPromises();

    expect(get).toHaveBeenCalledWith('/inbound/exceptions', expect.objectContaining({
      params: expect.objectContaining({ warehouse_id: warehouseId, mode: 'UJI' }), responseFormat: 'envelope',
    }));
    expect(wrapper.text()).toContain('delivery delay');
    expect(wrapper.text()).toContain('OD-06');
  });

  it('menampilkan penolakan akses tanpa angka', async () => {
    sessionStore.setAccount({
      accountId: 'uji-production', displayName: 'Production UJI', role: 'PRODUCTION',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const { ApiClientError } = await import('../shared/api/client');
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiClientError(403, {
      code: 'FORBIDDEN', message: 'Operasi ditolak', correlation_id: 'corr-1',
    }));

    const wrapper = mount(InboundExceptionsPage);
    await flushPromises();

    expect(wrapper.text()).toContain('ditolak');
    expect(wrapper.findAll('tbody tr')).toHaveLength(0);
  });
});
