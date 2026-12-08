import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import AuditEventsPage from '../pages/AuditEventsPage.vue';
import { apiClient } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';

const warehouseId = '10000000-0000-4000-8000-000000000001';

describe('AuditEventsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStore.clearAccount();
  });

  it('membaca event audit UJI dari API dengan gudang aktif', async () => {
    sessionStore.setAccount({
      accountId: 'uji-warehouse', displayName: 'Warehouse UJI', role: 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: {
      events: [{
        id: 'audit-1', actor_id: 'actor-1', warehouse_id: warehouseId, batch_id: 'batch-1', mode: 'UJI',
        action: 'IMPORT_STAGED', outcome: 'SUCCESS', correlation_id: 'correlation-1',
        context_safe: { kind: 'EXPECTED', row_count: 2 }, created_at: '2026-12-09T00:00:00.000Z',
      }], has_more: false, next_offset: null,
    } } as never);
    const wrapper = mount(AuditEventsPage);
    await flushPromises();
    expect(get).toHaveBeenCalledWith('/audit/events', expect.objectContaining({
      params: expect.objectContaining({ warehouse_id: warehouseId, limit: 50, offset: 0 }), responseFormat: 'envelope',
    }));
    expect(wrapper.text()).toContain('IMPORT_STAGED');
    expect(wrapper.text()).toContain('row_count: 2');
    expect(wrapper.text()).not.toContain('raw');
  });

  it('menampilkan empty state saat API tidak memiliki event', async () => {
    sessionStore.setAccount({
      accountId: 'uji-warehouse', displayName: 'Warehouse UJI', role: 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { events: [], has_more: false, next_offset: null } } as never);
    const wrapper = mount(AuditEventsPage);
    await flushPromises();
    expect(wrapper.text()).toContain('Belum ada event audit UJI');
  });
});
