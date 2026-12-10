import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createRouter, createMemoryHistory } from 'vue-router';
import AppShell from '../layouts/AppShell.vue';
import { DEFAULT_UJI_CONTEXT, sessionStore } from '../shared/session/session-context';

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    {
      path: '/',
      component: { template: '<div>Beranda</div>' },
      meta: {
        title: 'Beranda',
        description: 'Halaman beranda aplikasi',
      },
    },
    {
      path: '/:pathMatch(.*)*',
      component: { template: '<div>Placeholder</div>' },
    },
  ],
});

describe('AppShell Component Smoke Test', () => {
  beforeEach(() => {
    sessionStore.setAccount(DEFAULT_UJI_CONTEXT);
  });

  afterEach(() => {
    sessionStore.setAccount(DEFAULT_UJI_CONTEXT);
  });

  it('Harus merender identitas SIRIS, Context Strip, dan grup navigasi', async () => {
    router.push('/');
    await router.isReady();

    const wrapper = mount(AppShell, {
      global: {
        plugins: [router],
        stubs: {
          'router-view': {
            template: '<div class="test-router-view">Main Content</div>',
          },
        },
      },
    });

    const text = wrapper.text();

    // Verifikasi identitas brand
    expect(text).toContain('SIRIS');
    expect(text).toContain('PT Harina Chemicals Industry');

    // Verifikasi Context Strip (design.md signature)
    expect(text).toContain('Konteks:');
    expect(text).toContain('MODE UJI');
    expect(text).toContain('Gudang Bahan Baku');

    // Verifikasi Grup Navigasi
    expect(text).toContain('Utama');
    expect(text).toContain('Supplier Inbound');
    expect(text).toContain('Referensi');

    // Konteks bawaan UJI adalah PURCHASING: grup yang bukan miliknya tidak tampil (SRS-36 §6.2)
    expect(text).not.toContain('Persediaan');
    expect(text).not.toContain('Pengawasan');
  });

  function mountShell(attachToBody = false) {
    return mount(AppShell, {
      ...(attachToBody ? { attachTo: document.body } : {}),
      global: {
        plugins: [router],
        stubs: { 'router-view': { template: '<div />' } },
      },
    });
  }

  it('menu WAREHOUSE memuat Persediaan dan Audit, tanpa impor Purchasing', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = mountShell();
    const text = wrapper.text();
    expect(text).toContain('Persediaan');
    expect(text).toContain('Audit Proses');
    expect(text).toContain('Impor Penerimaan');
    expect(text).not.toContain('Impor Janji Supplier');
    expect(text).not.toContain('Metrik Supplier');
  });

  it('PRODUCTION hanya melihat Beranda sebagai tautan; Referensi Material WO belum siap', async () => {
    sessionStore.setRole('PRODUCTION');
    const wrapper = mountShell();
    const links = wrapper.findAll('nav a').map((a) => a.text());
    expect(links).toEqual(['Beranda']);
    expect(wrapper.text()).toContain('Referensi Material WO');
    expect(wrapper.findAll('nav [aria-disabled="true"]')).toHaveLength(1);
  });

  it('tidak pernah menampilkan menu UC-16', async () => {
    for (const role of ['PURCHASING', 'WAREHOUSE', 'PRODUCTION', 'MANAGEMENT'] as const) {
      sessionStore.setRole(role);
      expect(mountShell().text()).not.toContain('UC-16');
    }
  });

  it('Context Strip selalu menampilkan peran, gudang, dan mode', async () => {
    sessionStore.setRole('MANAGEMENT');
    const text = mountShell().text();
    expect(text).toContain('Peran:');
    expect(text).toContain('Management');
    expect(text).toContain('Gudang Bahan Baku (WH-01)');
    expect(text).toContain('MODE UJI');
  });

  it('menampilkan pemilih gudang dan mengganti konteks saat sesi punya beberapa gudang', async () => {
    sessionStore.setAccount({
      ...DEFAULT_UJI_CONTEXT,
      warehouses: [
        { id: 'WH-01', code: 'WH-01', name: 'Gudang Bahan Baku' },
        { id: 'WH-02', code: 'WH-02', name: 'Gudang Produk Jadi' },
      ],
      activeWarehouseId: 'WH-01',
    });
    const wrapper = mountShell();
    const select = wrapper.find('[data-testid="warehouse-switcher"]');
    expect(select.exists()).toBe(true);
    expect(select.findAll('option')).toHaveLength(2);

    await select.setValue('WH-02');
    expect(sessionStore.state.activeWarehouseId).toBe('WH-02');
    expect(sessionStore.activeWarehouse.value?.name).toBe('Gudang Produk Jadi');
    expect(wrapper.text()).toContain('Gudang Produk Jadi (WH-02)');
  });

  it('tidak menampilkan pemilih gudang bila sesi hanya punya satu gudang', async () => {
    sessionStore.setAccount(DEFAULT_UJI_CONTEXT);
    expect(mountShell().find('[data-testid="warehouse-switcher"]').exists()).toBe(false);
  });

  it('drawer mobile memindahkan fokus, menutup dengan Escape, dan mengembalikan fokus', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = mountShell(true);
    const trigger = wrapper.get('[aria-label="Buka navigasi"]');
    await trigger.trigger('click');
    await flushPromises();

    const drawer = wrapper.get('#primary-navigation');
    expect(drawer.attributes('role')).toBe('dialog');
    expect(drawer.attributes('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(wrapper.get('[aria-label="Tutup navigasi"]').element);

    await drawer.trigger('keydown', { key: 'Escape' });
    await flushPromises();

    expect(drawer.attributes('role')).toBeUndefined();
    expect(wrapper.get('[aria-label="Buka navigasi"]').attributes('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger.element);
    wrapper.unmount();
  });
});
