import { afterEach, describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import ModuleStatusPage from '../pages/ModuleStatusPage.vue';
import PlaceholderPage from '../pages/PlaceholderPage.vue';
import InboundHistoryPage from '../pages/inbound/InboundHistoryPage.vue';
import { router } from '../router';
import { FORBIDDEN_ROUTE_NAME } from '../router/access-guard';
import { PAGE_ACCESS, USER_ROLES, VIEW_ONLY_PAGES, type PageUcId } from '../shared/access/access-matrix';
import { MODULE_REGISTRY, getModuleDefinition } from '../shared/modules/module-registry';
import { DEFAULT_UJI_CONTEXT, sessionStore } from '../shared/session/session-context';

// SRS-62: halaman modul UC-01 sampai UC-15 dan status integrasi yang jujur.
// Batas: tes ini memeriksa render, routing, state, dan visibilitas role di sisi klien.
// Tidak ada API nyata yang dipanggil, jadi tidak ada klaim integrasi. Otorisasi server tidak
// diuji di sini (NOT RUN).

const ALL_UCS = Array.from({ length: 15 }, (_, i) => `UC-${String(i + 1).padStart(2, '0')}` as PageUcId);
const MODULE_UCS = ALL_UCS.filter((uc) => uc !== 'UC-07');

function rolesAllowed(uc: PageUcId) {
  return USER_ROLES.filter((role) => (PAGE_ACCESS[role] as readonly string[]).includes(uc));
}

function routeFor(uc: string) {
  return router.getRoutes().find((record) => record.meta.ucId === uc);
}

async function mountAt(
  ucId: string,
  loader?: () => Promise<readonly unknown[]>,
  dataSource?: 'SIMULATED',
) {
  const local = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/x',
        component: ModuleStatusPage,
        meta: { ucId, title: 'Judul uji', description: 'Deskripsi uji' },
      },
    ],
  });
  await local.push('/x');
  await local.isReady();
  const wrapper = mount(ModuleStatusPage, {
    props: { loader, dataSource },
    global: { plugins: [local] },
  });
  await flushPromises();
  return wrapper;
}

// Ganti role hanya dari route netral (Beranda). Watcher akses menimpa navigasi bila role berubah
// saat route aktif masih halaman use case yang tadinya sah, sehingga urutan tes bisa saling
// mengganggu. Beranda tidak dibatasi role, jadi pergantian role dari sana deterministik.
async function useRole(role: (typeof USER_ROLES)[number]) {
  await router.push('/');
  sessionStore.setRole(role);
  await flushPromises();
}

afterEach(async () => {
  await router.push('/');
  sessionStore.setAccount(DEFAULT_UJI_CONTEXT);
  await flushPromises();
});

describe('registri modul', () => {
  it('mencakup UC-01 sampai UC-15 kecuali UC-07 yang punya halaman sendiri', () => {
    expect(Object.keys(MODULE_REGISTRY).sort()).toEqual([...MODULE_UCS].sort());
    expect(getModuleDefinition('UC-07')).toBeNull();
    expect(getModuleDefinition('UC-99')).toBeNull();
    expect(getModuleDefinition('constructor')).toBeNull();
  });

  it('setiap entri bertatus PARTIAL atau BLOCKED dan punya kebutuhan integrasi', () => {
    for (const uc of MODULE_UCS) {
      const definition = getModuleDefinition(uc);
      expect(definition, uc).not.toBeNull();
      expect(['PARTIAL', 'BLOCKED'], uc).toContain(definition?.status);
      expect(definition?.dependencies.length, uc).toBeGreaterThan(0);
    }
  });
});

describe('route UC-01 sampai UC-15', () => {
  // UC-01 dikecualikan: route-nya milik halaman impor PR #11 dan SRS-82, jadi SRS-62 tidak
  // mengganti komponennya (arahan PM, 9 Des). Selain UC-01, tidak ada route yang placeholder.
  const EXPECTED_COMPONENT: Partial<Record<PageUcId, unknown>> = {
    'UC-01': PlaceholderPage,
    'UC-07': InboundHistoryPage,
  };

  it('semua use case punya route; selain UC-01 tidak ada yang placeholder', () => {
    for (const uc of ALL_UCS) {
      const record = routeFor(uc);
      expect(record, uc).toBeDefined();
      const component = record?.components?.default;
      expect(component, uc).toBe(EXPECTED_COMPONENT[uc] ?? ModuleStatusPage);
    }
  });

  it('route UC-01 tidak ditimpa ModuleStatusPage dan tetap bernama inbound-import-reference', () => {
    const record = routeFor('UC-01');
    expect(record?.name).toBe('inbound-import-reference');
    expect(record?.path).toBe('/inbound/import-reference');
    expect(record?.components?.default).not.toBe(ModuleStatusPage);
  });

  describe.each(MODULE_UCS)('%s', (uc) => {
    it('dapat dibuka oleh role yang berizin dan menampilkan status integrasi', async () => {
      const [role] = rolesAllowed(uc);
      await useRole(role);
      const record = routeFor(uc);
      await router.push(record!.path);
      await flushPromises();
      expect(router.currentRoute.value.meta.ucId).toBe(uc);
      const wrapper = mount(ModuleStatusPage, { global: { plugins: [router] } });
      await flushPromises();
      expect(wrapper.text()).toContain(uc);
      expect(wrapper.text()).toContain(String(record?.meta.title));
      expect(wrapper.find('[data-testid="integration-status"]').exists()).toBe(true);
      expect(wrapper.find('[data-testid="data-source"]').text()).toContain('belum terhubung');
      expect(wrapper.text()).not.toContain('Struktur Antarmuka');
      expect(wrapper.find('.siris-alert--success').exists()).toBe(false);
    });

    it('diarahkan ke akses ditolak untuk role yang tidak berizin', async () => {
      const denied = USER_ROLES.filter((role) => !rolesAllowed(uc).includes(role));
      for (const role of denied) {
        await useRole(role);
        await router.push(routeFor(uc)!.path);
        await flushPromises();
        expect(router.currentRoute.value.name, `${uc} ${role}`).toBe(FORBIDDEN_ROUTE_NAME);
      }
    });
  });
});

describe('ModuleStatusPage: state', () => {
  it('menampilkan unavailable tanpa tombol dan tanpa data bila tidak ada loader', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountAt('UC-12');
    expect(wrapper.text()).toContain('Integrasi belum tersedia');
    expect(wrapper.text()).toContain('Tidak ada data simulasi');
    expect(wrapper.findAll('button')).toHaveLength(0);
    expect(wrapper.find('table').exists()).toBe(false);
  });

  it('menampilkan unauthorized untuk role tanpa izin walau route dibuka langsung', async () => {
    sessionStore.setRole('PURCHASING');
    const wrapper = await mountAt('UC-12', () => Promise.resolve([{ id: 1 }]));
    expect(wrapper.text()).toContain('Akses ditolak');
    expect(wrapper.text()).not.toContain('baris dimuat');
  });

  it('memperbarui state saat role berubah', async () => {
    sessionStore.setRole('PURCHASING');
    const wrapper = await mountAt('UC-12');
    expect(wrapper.text()).toContain('Akses ditolak');
    sessionStore.setRole('WAREHOUSE');
    await flushPromises();
    expect(wrapper.text()).not.toContain('Akses ditolak');
    expect(wrapper.text()).toContain('Integrasi belum tersedia');
  });

  it('menampilkan loading selama loader belum selesai', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountAt('UC-12', () => new Promise(() => undefined));
    expect(wrapper.text()).toContain('Memuat data');
  });

  it('menampilkan empty bila loader mengembalikan daftar kosong', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountAt('UC-12', () => Promise.resolve([]));
    expect(wrapper.text()).toContain('Belum ada data untuk ditampilkan');
  });

  it('menampilkan error generik dan hanya satu tombol Coba lagi', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountAt('UC-12', () => Promise.reject(new Error('rahasia internal')));
    expect(wrapper.text()).toContain('Data gagal dimuat');
    expect(wrapper.text()).not.toContain('rahasia internal');
    const buttons = wrapper.findAll('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].text()).toContain('Coba lagi');
  });

  it('Coba lagi memanggil loader ulang dan pulih bila berhasil', async () => {
    sessionStore.setRole('WAREHOUSE');
    let calls = 0;
    const wrapper = await mountAt('UC-12', () => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error('gagal')) : Promise.resolve([{ id: 1 }, { id: 2 }]);
    });
    expect(wrapper.text()).toContain('Data gagal dimuat');
    await wrapper.find('button').trigger('click');
    await flushPromises();
    expect(calls).toBe(2);
    expect(wrapper.text()).toContain('2 baris dimuat');
    expect(wrapper.findAll('button')).toHaveLength(0);
  });

  it('tidak menyebut data backend bila loader tidak menyatakan asal data', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountAt('UC-12', () => Promise.resolve([{ id: 1 }]));
    const label = wrapper.find('[data-testid="data-source"]').text();
    expect(label).toContain('belum dinyatakan');
    expect(label).not.toContain('SIMULATED');
    expect(wrapper.text()).not.toContain('Data SIMULATED');
  });

  it('menandai data SIMULATED sebagai bukan data backend', async () => {
    sessionStore.setRole('WAREHOUSE');
    const wrapper = await mountAt('UC-12', () => Promise.resolve([{ id: 1 }]), 'SIMULATED');
    const label = wrapper.find('[data-testid="data-source"]').text();
    expect(label).toContain('SIMULATED');
    expect(label).toContain('bukan data backend');
    expect(wrapper.text()).toContain('bukan bukti persistence');
  });

  it('membuang hasil loader lama dan memuat ulang saat konteks sesi berganti', async () => {
    sessionStore.setRole('WAREHOUSE');
    const pending: Array<(rows: readonly unknown[]) => void> = [];
    const wrapper = await mountAt(
      'UC-12',
      () =>
        new Promise((resolve) => {
          pending.push(resolve);
        }),
    );
    expect(pending).toHaveLength(1);
    sessionStore.setAccount({ ...DEFAULT_UJI_CONTEXT, accountId: 'uji-akun-lain', role: 'WAREHOUSE' });
    await flushPromises();
    expect(pending).toHaveLength(2);
    pending[0]([{ id: 'lama' }]);
    await flushPromises();
    expect(wrapper.text()).toContain('Memuat data');
    expect(wrapper.text()).not.toContain('1 baris dimuat');
    pending[1]([{ id: 1 }, { id: 2 }]);
    await flushPromises();
    expect(wrapper.text()).toContain('2 baris dimuat');
  });

  it('menandai UC-11 dan UC-12 sebagai hanya lihat', async () => {
    sessionStore.setRole('WAREHOUSE');
    for (const uc of VIEW_ONLY_PAGES) {
      const wrapper = await mountAt(uc);
      expect(wrapper.text(), uc).toContain('Hanya lihat');
    }
  });
});
