import { afterEach, describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { Component } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import InventoryMetricsPage from '../pages/inventory/InventoryMetricsPage.vue';
import ReconciliationPage from '../pages/inventory/ReconciliationPage.vue';
import { router } from '../router';
import { rejection } from '../shared/reconciliation/reconciliation-screen';
import { DEFAULT_UJI_CONTEXT, sessionStore } from '../shared/session/session-context';

// SRS-67: halaman UC-12 dan UC-14 dengan fixture SIMULATED (PR #59 dan #60, Draft).
// Batas: tes ini memeriksa render, state, dan label sumber data di sisi klien. Tidak ada API
// nyata yang dipanggil, jadi tidak ada klaim integrasi atau persistence. Otorisasi server: NOT RUN.

async function mountPage(
  page: Component,
  ucId: string,
  loader?: () => Promise<readonly unknown[]>,
) {
  const local = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/x', component: page, meta: { ucId, title: 'Judul uji', description: 'Deskripsi uji' } }],
  });
  await local.push('/x');
  await local.isReady();
  const wrapper = mount(page, { props: { loader }, global: { plugins: [local] } });
  await flushPromises();
  return wrapper;
}

afterEach(async () => {
  await router.push('/');
  sessionStore.setAccount(DEFAULT_UJI_CONTEXT);
  await flushPromises();
});

describe('UC-12 rekonsiliasi dengan fixture SIMULATED', () => {
  it('menandai data SIMULATED, bukan backend, dan hanya lihat tanpa tombol aksi', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountPage(ReconciliationPage, 'UC-12');
    const label = wrapper.find('[data-testid="data-source"]').text();
    expect(label).toContain('SIMULATED');
    expect(label).toContain('bukan data backend');
    expect(wrapper.text()).toContain('Hanya lihat');
    expect(wrapper.text()).toContain('bukan bukti persistence');
    expect(wrapper.findAll('button')).toHaveLength(0);
  });

  it('menampilkan tujuh material dan jumlah per status', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountPage(ReconciliationPage, 'UC-12');
    expect(wrapper.findAll('tr[data-status]')).toHaveLength(7);
    expect(wrapper.find('[data-testid="count-MATCHED"]').text()).toBe('1');
    expect(wrapper.find('[data-testid="count-DISCREPANCY"]').text()).toBe('2');
    for (const status of ['COUNT_MISSING', 'NOT_COUNTED', 'STOCK_MISSING', 'UOM_MISMATCH']) {
      expect(wrapper.find(`[data-testid="count-${status}"]`).text(), status).toBe('1');
    }
  });

  it('selisih yang tidak ada ditampilkan Tidak dihitung, fisik 0 tetap angka sah', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountPage(ReconciliationPage, 'UC-12');
    const rows = wrapper.findAll('tr[data-status]');
    const notCounted = rows.find((row) => row.attributes('data-status') === 'NOT_COUNTED');
    expect(notCounted?.text()).toContain('Tidak ada');
    expect(notCounted?.text()).toContain('Tidak dihitung');
    const unmatched = rows.filter((row) =>
      ['COUNT_MISSING', 'NOT_COUNTED', 'STOCK_MISSING', 'UOM_MISMATCH'].includes(row.attributes('data-status') ?? ''),
    );
    for (const row of unmatched) expect(row.text()).toContain('Tidak dihitung');
    const zero = rows.find((row) => row.text().includes('0.000000 PCS'));
    expect(zero?.attributes('data-status')).toBe('DISCREPANCY');
    expect(zero?.text()).toContain('-3.000000');
  });

  it('run kosong tampil kosong, bukan error', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountPage(ReconciliationPage, 'UC-12', () => Promise.resolve([]));
    expect(wrapper.text()).toContain('Belum ada data untuk ditampilkan');
    expect(wrapper.text()).not.toContain('Data gagal dimuat');
    expect(wrapper.find('table').exists()).toBe(false);
  });

  it('penolakan konteks menolak seluruh run tanpa baris parsial', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountPage(ReconciliationPage, 'UC-12', () =>
      Promise.resolve([rejection('WAREHOUSE_MISMATCH')]),
    );
    expect(wrapper.text()).toContain('Run ditolak (WAREHOUSE_MISMATCH)');
    expect(wrapper.text()).toContain('tidak ada baris parsial');
    expect(wrapper.find('table').exists()).toBe(false);
  });

  it('kegagalan memuat tampil generik dan role tanpa izin ditolak', async () => {
    sessionStore.setRole('WAREHOUSE');
    const failed = await mountPage(ReconciliationPage, 'UC-12', () => Promise.reject(new Error('rahasia internal')));
    expect(failed.text()).toContain('Data gagal dimuat');
    expect(failed.text()).not.toContain('rahasia internal');
    sessionStore.setRole('PURCHASING');
    const denied = await mountPage(ReconciliationPage, 'UC-12');
    expect(denied.text()).toContain('Akses ditolak');
    expect(denied.find('table').exists()).toBe(false);
  });
});

describe('UC-14 metrik persediaan dengan fixture SIMULATED', () => {
  it('menandai data SIMULATED dan bentuk belum sama dengan DOC-09', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountPage(InventoryMetricsPage, 'UC-14');
    const label = wrapper.find('[data-testid="data-source"]').text();
    expect(label).toContain('SIMULATED');
    expect(label).toContain('bukan data backend');
    expect(wrapper.text()).toContain('belum sama dengan');
    expect(wrapper.findAll('button')).toHaveLength(0);
  });

  it('menampilkan tiga kelompok; AMBIGUOUS_ORDER tanpa angka dan tanpa run terbaru', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountPage(InventoryMetricsPage, 'UC-14');
    const groups = wrapper.findAll('section[data-ambiguous]');
    expect(groups).toHaveLength(3);
    const ambiguous = wrapper.find('section[data-ambiguous="true"]');
    expect(ambiguous.text()).toContain('Urutan commit belum pasti');
    expect(ambiguous.find('[data-testid="latest-run"]').text()).toBe('tidak dipilih');
    expect(ambiguous.find('[data-testid="i-exact"]').exists()).toBe(false);
    expect(ambiguous.text()).not.toContain('%');
  });

  it('persen tidak dibulatkan dan data tidak cukup bukan 0', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountPage(InventoryMetricsPage, 'UC-14');
    const [first, , third] = wrapper.findAll('section[data-ambiguous]');
    expect(first.find('[data-testid="i-exact"]').text()).toBe('1 dari 3 (33.333333333333336%)');
    expect(first.find('[data-testid="i-cover"]').text()).toBe('3 dari 4 (75%)');
    expect(first.findAll('tbody tr')).toHaveLength(3);
    expect(first.find('[data-testid="excluded"]').text()).toContain('Belum dihitung');
    expect(third.find('[data-testid="i-exact"]').text()).toBe('Data tidak cukup');
    expect(third.find('[data-testid="i-cover"]').text()).toBe('0 dari 2 (0%)');
    expect(third.find('[data-testid="i-var-insufficient"]').text()).toContain('Data tidak cukup');
  });

  it('hasil kosong tampil kosong, bukan error', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountPage(InventoryMetricsPage, 'UC-14', () => Promise.resolve([]));
    expect(wrapper.text()).toContain('Belum ada data untuk ditampilkan');
    expect(wrapper.text()).not.toContain('Data gagal dimuat');
  });

  it('role tanpa izin ditolak', async () => {
    sessionStore.setRole('PURCHASING');
    const wrapper = await mountPage(InventoryMetricsPage, 'UC-14');
    expect(wrapper.text()).toContain('Akses ditolak');
    expect(wrapper.find('section[data-ambiguous]').exists()).toBe(false);
  });
});
