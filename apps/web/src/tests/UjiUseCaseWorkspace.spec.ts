import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const harness = vi.hoisted(() => ({
  route: { meta: { ucId: 'UC-01', title: 'Impor Referensi Inbound' } },
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock('vue-router', () => ({ useRoute: () => harness.route }));
vi.mock('../shared/api/client', () => ({
  ApiClient: class {
    get = harness.get;
    post = harness.post;
  },
  ApiClientError: class extends Error {
    constructor(message: string) { super(message); }
  },
}));

import UjiUseCaseWorkspace from '../pages/UjiUseCaseWorkspace.vue';

const model = {
  ucId: 'UC-01', title: 'Impor Referensi Inbound', mode: 'UJI', capability: 'UJI — Bisa dicoba',
  source: 'expected.proposed-0.1.json', contractStatus: 'PROPOSED', openDecisions: [],
  columns: ['row_number', 'source_ref'], rows: [{ row_number: 1, source_ref: 'UJI-IN-001' }],
  viewOnly: false, rowCount: 1, negativeCases: [{ caseId: 'UJI-EXP-NEG-01', description: 'foreign reference', expectedIssue: 'MISSING_REFERENCE' }],
};

describe('UjiUseCaseWorkspace', () => {
  beforeEach(() => {
    harness.route.meta = { ucId: 'UC-01', title: 'Impor Referensi Inbound' };
    harness.get.mockReset().mockResolvedValue({ data: model });
    harness.post.mockReset().mockResolvedValue({ data: {
      status: 'VALID', errorCount: 0, warningCount: 0, rowCount: 2, fingerprint: 'a'.repeat(64),
      issues: [], structural_validation: 'NOT RUN', scenario: 'valid', selected_case: null,
    } });
  });

  it('memuat dataset melalui API dan menjalankan validasi business pada pilihan skenario', async () => {
    const wrapper = mount(UjiUseCaseWorkspace);
    await flushPromises();
    expect(harness.get).toHaveBeenCalledWith('/uji/workbench/UC-01', expect.objectContaining({ headers: expect.objectContaining({ 'X-SIRIS-UJI-Mode': 'UJI' }) }));
    expect(wrapper.text()).toContain('UJI-IN-001');
    await wrapper.get('#scenario').setValue('negative');
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(harness.post).toHaveBeenCalledWith('/uji/imports/expected/validate', { scenario: 'negative', negativeCaseId: 'UJI-EXP-NEG-01' }, expect.any(Object));
    expect(wrapper.text()).toContain('Validasi business UJI selesai');
    expect(wrapper.text()).toContain('Structural validation: belum dijalankan');
  });

  it('menampilkan kegagalan API tanpa menyembunyikan state halaman', async () => {
    harness.get.mockRejectedValueOnce(new Error('Konteks UJI tidak dapat dibaca.'));
    const wrapper = mount(UjiUseCaseWorkspace);
    await flushPromises();
    expect(wrapper.text()).toContain('Permintaan gagal');
    expect(wrapper.text()).toContain('Data UJI tidak dapat dimuat.');
  });
});
