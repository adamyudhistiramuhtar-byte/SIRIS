import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import EvidenceArchivePage from '../pages/inventory/EvidenceArchivePage.vue';
import { apiClient } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';

const warehouseId = '10000000-0000-4000-8000-000000000001';

describe('EvidenceArchivePage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStore.clearAccount();
  });

  it('mengunggah evidence ke baris stok dan menampilkan metadata', async () => {
    sessionStore.setAccount({
      accountId: 'uji-warehouse', displayName: 'Warehouse UJI', role: 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const lineId = '20000000-0000-4000-8000-000000000001';
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { items: [{
      id: 'snapshot-1', cutoff_id: 'cutoff-1', created_at: new Date().toISOString(),
      lines: [{ id: lineId, material_code: 'UJI-MAT-01', uom: 'KG', system_quantity: '10.000000' }],
    }] } } as never);
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {
      evidence_id: '30000000-0000-4000-8000-000000000001', stock_line_id: lineId,
      file_name: 'bukti.png', size_bytes: 68, media_type: 'image/png',
    } } as never);

    const wrapper = mount(EvidenceArchivePage);
    await flushPromises();
    expect(wrapper.text()).toContain('UJI-MAT-01');

    const file = new File([new Uint8Array([1, 2, 3])], 'bukti.png', { type: 'image/png' });
    const input = wrapper.find('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    const uploadButton = wrapper.findAll('button').find((button) => button.text().includes('Unggah evidence'));
    await uploadButton?.trigger('click');
    await flushPromises();

    expect(post).toHaveBeenCalledWith('/evidence', expect.any(FormData), expect.objectContaining({
      headers: expect.objectContaining({ 'Idempotency-Key': expect.any(String) }),
      responseFormat: 'envelope',
    }));
    const body = post.mock.calls[0]?.[1] as FormData;
    expect(body.get('stock_line_id')).toBe(lineId);
    expect(wrapper.text()).toContain('Metadata evidence');
  });

  it('menonaktifkan unggah untuk role tanpa izin', async () => {
    sessionStore.setAccount({
      accountId: 'uji-purchasing', displayName: 'Purchasing UJI', role: 'PURCHASING',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const wrapper = mount(EvidenceArchivePage);
    await flushPromises();
    expect(wrapper.text()).toContain('tidak berhak mengunggah');
  });
});
