import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createRouter, createMemoryHistory } from 'vue-router';
import ImportValidationPage from '../pages/ImportValidationPage.vue';
import { apiClient } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';

const warehouseId = '10000000-0000-4000-8000-000000000001';

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    {
      path: '/imports/validation',
      name: 'import-validation',
      component: ImportValidationPage,
      meta: {
        title: 'Validasi Impor',
        description: 'Jalankan validasi internal batch impor UJI dan baca preview tersimpan',
        ucId: 'UC-16',
        sprint: 'Sprint 3',
        role: 'Purchasing, Warehouse',
      },
    },
    { path: '/:pathMatch(.*)*', component: { template: '<div>Placeholder</div>' } },
  ],
});

function mountPage() {
  return mount(ImportValidationPage, {
    global: { plugins: [router] },
  });
}

describe('ImportValidationPage (UC-16)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStore.clearAccount();
  });

  it('memuat riwayat batch dan menjalankan validasi melalui endpoint staging UJI', async () => {
    sessionStore.setAccount({
      accountId: 'uji-purchasing', displayName: 'Purchasing UJI', role: 'PURCHASING',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const get = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ data: { items: [{
        batch_id: 'batch-1', kind: 'EXPECTED', warehouse_id: warehouseId, mode: 'UJI',
        status: 'STAGED', preview_state: null, row_count: 1, source_reference: 'UJI-SRC-EXP-001', created_at: '2026-12-09T00:00:00Z',
      }] } } as never)
      .mockResolvedValueOnce({ data: {
        batch_id: 'batch-1', status: 'INVALID', status_contract_status: 'PROPOSED',
        error_count: 1, warning_count: 0, row_count: 1, issues: [{
          id: 'issue-1', code: 'SOURCE_REQUIRED', severity: 'ERROR', message: 'Sumber referensi belum tersedia.',
          rowNumbers: [1], row_numbers: [1], field: 'source_reference',
        }],
        normalized_rows: [{ row_number: 1, component: 'file', normalized: { source_reference: 'UJI-SRC-EXP-001' } }],
        fingerprint: 'UJI-sha256-placeholder', validation_version: 'srs34-business-validator@b3253627b6ac63d80b18485f7d4167bd10cd3f99',
        reference_snapshot_hash: 'hash', reference_revision: null, reference_revision_status: 'SOURCE REQUIRED',
        audit_event_status: 'RECORDED', commit_enabled: false, preview_expires_at: '2026-12-09T00:30:00Z',
      } } as never);
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {} } as never);

    const wrapper = mountPage();
    await flushPromises();

    expect(get).toHaveBeenNthCalledWith(1, '/imports', expect.objectContaining({
      params: expect.objectContaining({ kind: 'EXPECTED', warehouse_id: warehouseId }), responseFormat: 'envelope',
    }));

    const runButton = wrapper.findAll('button').find((item) => item.text().includes('Jalankan validasi UJI'));
    expect(runButton).toBeDefined();
    await runButton!.trigger('click');
    await flushPromises();

    expect(post).toHaveBeenCalledWith('/imports/batch-1/validation', undefined, { responseFormat: 'envelope' });
    expect(get).toHaveBeenNthCalledWith(2, '/imports/batch-1/preview', { responseFormat: 'envelope' });

    expect(wrapper.text()).toContain('Hasil validasi');
    expect(wrapper.text()).toContain('INVALID');
    expect(wrapper.text()).toContain('SOURCE_REQUIRED');
    expect(wrapper.text()).toContain('dinonaktifkan');
  });

  it('menolak aksi validasi ketika tidak ada batch STAGED yang tersedia', async () => {
    sessionStore.setAccount({
      accountId: 'uji-warehouse', displayName: 'Warehouse UJI', role: 'WAREHOUSE',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { items: [] } } as never);

    const wrapper = mountPage();
    await flushPromises();

    const button = wrapper.findAll('button').find((item) => item.text().includes('Jalankan validasi UJI'));
    expect(button).toBeDefined();
    expect(button!.attributes('disabled')).toBeDefined();
    expect(wrapper.text()).toContain('Belum ada batch STAGED');
  });
});
