import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const harness = vi.hoisted(() => ({
  route: { meta: { title: 'Pemberitahuan Inbound', apiPath: '/inbound/notifications' } },
  get: vi.fn(),
}));
vi.mock('vue-router', () => ({ useRoute: () => harness.route }));
vi.mock('../shared/api/client', () => ({
  apiClient: { get: harness.get },
  ApiClientError: class extends Error {
    constructor(public statusCode: number, message: string) { super(message); }
  },
}));

import ApiBackedListPage from '../pages/ApiBackedListPage.vue';
import { sessionStore, DEFAULT_UJI_CONTEXT } from '../shared/session/session-context';

describe('Halaman placeholder yang tersambung ke API', () => {
  beforeEach(() => {
    sessionStore.setAccount(DEFAULT_UJI_CONTEXT);
    harness.route.meta = { title: 'Pemberitahuan Inbound', apiPath: '/inbound/notifications' };
    harness.get.mockReset().mockResolvedValue({ data: { items: [{ notification_id: 'NOTIF-1', category: 'delivery_delay' }] } });
  });

  it('memuat data dari endpoint yang ditentukan rute', async () => {
    const wrapper = mount(ApiBackedListPage);
    await flushPromises();
    expect(harness.get).toHaveBeenCalledWith('/inbound/notifications', expect.objectContaining({
      params: expect.objectContaining({ mode: 'UJI' }), responseFormat: 'envelope',
    }));
    expect(wrapper.text()).toContain('NOTIF-1');
    expect(wrapper.text()).toContain('delivery_delay');
  });

  it('menampilkan penolakan akses tanpa data palsu', async () => {
    const { ApiClientError } = await import('../shared/api/client');
    harness.get.mockRejectedValueOnce(new ApiClientError(403, { code: 'FORBIDDEN', message: 'Ditolak', correlation_id: 'x' } as never));
    const wrapper = mount(ApiBackedListPage);
    await flushPromises();
    expect(wrapper.text()).toContain('Akses ditolak');
    expect(wrapper.text()).not.toContain('NOTIF-1');
  });
  it('memberi label header yang terbaca, tanggal lokal, dan area gulir agar tabel tidak terpotong', async () => {
    harness.get.mockResolvedValue({ data: { items: [{
      notification_id: 'NOTIF-1', inbound_id: 'in-1', created_at: '2026-12-13T10:49:36.552Z', kolom_baru_id: 'x',
    }] } });
    const wrapper = mount(ApiBackedListPage);
    await flushPromises();
    const headers = wrapper.findAll('th').map((header) => header.text());
    expect(headers).toEqual(['ID notifikasi', 'ID inbound', 'Dibuat pada', 'Kolom baru ID']);
    expect(wrapper.find('div.overflow-x-auto table').exists()).toBe(true);
    expect(wrapper.find('[role="region"]').attributes('tabindex')).toBe('0');
    expect(wrapper.text()).not.toContain('2026-12-13T10:49:36.552Z');
  });
});
