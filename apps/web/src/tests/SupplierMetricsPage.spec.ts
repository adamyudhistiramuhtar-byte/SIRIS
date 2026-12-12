import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import SupplierMetricsPage from '../pages/inbound/SupplierMetricsPage.vue';
import { apiClient } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';

const warehouseId = '10000000-0000-4000-8000-000000000001';

function metric(metricName: string, unit: string, value: number | null, numerator: number | null, denominator: number | null) {
  return {
    metric: metricName, unit, value, numerator, denominator, excluded_count: 1,
    exclusions: [], unavailable_reason: value === null ? 'ZERO_DENOMINATOR' : null,
    eligibility: 'FINAL_ONLY', source_refs: [], data_status: 'UJI', decision_status: 'CANDIDATE_UJI',
  };
}

describe('SupplierMetricsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStore.clearAccount();
  });

  it('memuat metrik supplier UJI dari API dan menandai status kandidat', async () => {
    sessionStore.setAccount({
      accountId: 'uji-purchasing', displayName: 'Purchasing UJI', role: 'PURCHASING',
      warehouses: [{ id: warehouseId, code: 'WH-UJI', name: 'Gudang UJI' }], activeWarehouseId: warehouseId, mode: 'UJI',
    });
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: {
      contract_status: 'CANDIDATE', data_status: 'UJI', fixture_version: 'uji-0.1', oracle_version: 'oracle-0.1',
      generated_at: '2026-12-09T00:00:00.000Z',
      metrics: {
        otd_r: metric('OTD_R', 'PERCENT', 75, 3, 4),
        otd_c: metric('OTD_C', 'PERCENT', 66.6667, 2, 3),
        quantity_mismatch_rate: metric('QUANTITY_MISMATCH_RATE', 'PERCENT', 50, 2, 4),
        s_lead: metric('S_LEAD', 'DAYS', 2.5, 10, 4),
        s_change: metric('S_CHANGE', 'COUNT', 2, 2, null),
      },
      s_fill: [{ ...metric('S_FILL', 'PERCENT', 90, 90, 100), group: { supplier_code: 'UJI-SUP-A', material_code: 'UJI-MAT-A', uom: 'KG' } }],
      open_decisions: ['OD-06: eligibility final belum ditutup.'],
      source_status: 'UJI_FIXTURE', fixture_warehouse_id: warehouseId,
    } } as never);

    const wrapper = mount(SupplierMetricsPage);
    await flushPromises();

    expect(get).toHaveBeenCalledWith('/inbound/metrics', expect.objectContaining({
      params: expect.objectContaining({ warehouse_id: warehouseId }), responseFormat: 'envelope',
    }));
    expect(wrapper.text()).toContain('75.00%');
    expect(wrapper.text()).toContain('OTD-R');
    expect(wrapper.text()).toContain('UJI-SUP-A');
    expect(wrapper.text()).toContain('OD-06');
    expect(wrapper.text()).toContain('Filter periode belum tersedia');
    expect(wrapper.find('[data-testid="metrics-filter-status"]').exists()).toBe(true);
  });

  it('menampilkan pesan saat sesi tidak memiliki gudang aktif', async () => {
    sessionStore.clearAccount();
    const get = vi.spyOn(apiClient, 'get');
    const wrapper = mount(SupplierMetricsPage);
    await flushPromises();
    expect(get).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain('Sesi tidak memiliki gudang aktif');
  });
});
