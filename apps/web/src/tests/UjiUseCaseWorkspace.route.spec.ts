import { flushPromises, mount } from '@vue/test-utils';
import type { Component } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { router } from '../router';
import { sessionStore } from '../shared/session/session-context';
import { DEFAULT_UJI_CONTEXT } from '../shared/session/session-context';
import UjiUseCaseWorkspace from '../pages/UjiUseCaseWorkspace.vue';
import type { VueWrapper } from '@vue/test-utils';

const harness = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('../shared/api/client', () => ({
  ApiClient: class {
    get = harness.get;
    post = harness.post;
  },
  ApiClientError: class extends Error {
    constructor(message: string) { super(message); }
  },
}));

const uc07Model = {
  ucId: 'UC-07', title: 'Riwayat Inbound', mode: 'UJI', capability: 'UJI — Bisa dicoba',
  source: 'Fixture EXPECTED dan COMMITMENT UJI', contractStatus: 'PROPOSED', openDecisions: [],
  columns: ['inbound_ref', 'requested_date', 'events'],
  rows: [{
    inbound_ref: 'UJI-IN-001', requested_date: '2026-11-10',
    events: [
      { event_ref: 'UJI-COM-001', event_type: 'INITIAL', promised_date: '2026-11-11' },
      { event_ref: 'UJI-COM-002', event_type: 'CHANGE', promised_date: '2026-11-13' },
    ],
  }],
  viewOnly: false, rowCount: 1, negativeCases: [],
};

let activeWrapper: VueWrapper | null = null;

async function mountUc07Route() {
  await router.push('/inbound/history');
  const route = router.currentRoute.value;
  const component = route.matched.at(-1)?.components?.default;
  const wrapper = mount(component as Component, { global: { plugins: [router] } });
  activeWrapper = wrapper;
  await flushPromises();
  return { route, wrapper };
}

describe('UC-07 routed UJI workbench', () => {
  beforeEach(async () => {
    activeWrapper = null;
    sessionStore.setAccount(DEFAULT_UJI_CONTEXT);
    harness.get.mockReset().mockResolvedValue({ data: uc07Model });
    harness.post.mockReset();
    await router.push('/');
  });

  afterEach(() => {
    activeWrapper?.unmount();
    activeWrapper = null;
  });

  it('routes UC-07 to the active workbench and renders API-backed event history', async () => {
    const { route, wrapper } = await mountUc07Route();
    expect(route.meta.ucId).toBe('UC-07');
    expect(route.matched.at(-1)?.components?.default).toBe(UjiUseCaseWorkspace);
    expect(harness.get).toHaveBeenCalledWith('/uji/workbench/UC-07', expect.objectContaining({
      headers: expect.objectContaining({ 'X-SIRIS-UJI-Mode': 'UJI' }),
    }));
    expect(wrapper.text()).toContain('UJI-IN-001');
    expect(wrapper.text()).toContain('INITIAL');
    expect(wrapper.text()).toContain('CHANGE');
    expect(wrapper.text()).toContain('2026-11-10');
  });

  it('renders the API-backed empty state for UC-07', async () => {
    harness.get.mockResolvedValueOnce({ data: { ...uc07Model, rows: [], rowCount: 0 } });
    const { wrapper } = await mountUc07Route();
    expect(wrapper.text()).toContain('Belum ada data UJI');
    expect(wrapper.text()).toContain('Tidak ada baris yang cocok');
  });

  it('renders the API error state for UC-07', async () => {
    harness.get.mockRejectedValueOnce(new Error('API tidak tersedia'));
    const { wrapper } = await mountUc07Route();
    expect(wrapper.text()).toContain('Permintaan gagal');
    expect(wrapper.text()).toContain('Data UJI tidak dapat dimuat.');
  });
});
