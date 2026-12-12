import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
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

  it('menampilkan state loading yang dapat dilihat dan mempertahankan aria-busy', async () => {
    const resolveLoads: Array<(value: { data: typeof model }) => void> = [];
    harness.get.mockImplementation(() => new Promise((resolve) => { resolveLoads.push(resolve); }));
    const wrapper = mount(UjiUseCaseWorkspace);
    expect(harness.get).toHaveBeenCalled();
    await nextTick();
    expect(wrapper.get('[role="status"]').text()).toContain('Memuat dataset UJI');
    expect(wrapper.get('main').attributes('aria-busy')).toBe('true');
    resolveLoads.forEach((resolve) => resolve({ data: model }));
    await flushPromises();
    expect(wrapper.get('main').attributes('aria-busy')).toBe('false');
  });

  it('merender finding batch dan committed snapshot sebagai baris berbeda', async () => {
    harness.post.mockResolvedValueOnce({ data: {
      status: 'VALID', errorCount: 0, warningCount: 2, rowCount: 2, fingerprint: 'b'.repeat(64),
      issues: [
        { id: 'warn-current-batch', severity: 'WARNING', code: 'DUPLICATE_SOURCE', message: 'Duplicate dalam batch.', decisionStatus: 'PROPOSED', diagnosticOrigin: 'CURRENT_BATCH' },
        { id: 'warn-committed-snapshot', severity: 'WARNING', code: 'DUPLICATE_SOURCE', message: 'Ada pada committed snapshot.', decisionStatus: 'PROPOSED', diagnosticOrigin: 'COMMITTED_SNAPSHOT' },
      ],
      structural_validation: 'NOT RUN', scenario: 'valid', selected_case: null,
    } });
    const wrapper = mount(UjiUseCaseWorkspace);
    await flushPromises();
    await wrapper.get('button').trigger('click');
    await flushPromises();

    expect(wrapper.get('tbody').findAll('tr')).toHaveLength(2);
    expect(wrapper.text()).toContain('CURRENT_BATCH');
    expect(wrapper.text()).toContain('COMMITTED_SNAPSHOT');
    expect(wrapper.text()).toContain('2 warning');
  });

  it('mempertahankan pesan sukses reset setelah data UC-15 dimuat ulang', async () => {
    harness.route.meta = { ucId: 'UC-15', title: 'Audit Proses' };
    harness.post.mockResolvedValueOnce({ data: { clearedAuditEvents: 2 } });
    const wrapper = mount(UjiUseCaseWorkspace);
    await flushPromises();
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('State UJI direset. 2 event audit simulasi dihapus.');
    expect(harness.get).toHaveBeenCalledTimes(2);
  });

  it('tidak menampilkan sukses ketika reset gagal', async () => {
    harness.route.meta = { ucId: 'UC-15', title: 'Audit Proses' };
    harness.post.mockRejectedValueOnce(new Error('reset failed'));
    const wrapper = mount(UjiUseCaseWorkspace);
    await flushPromises();
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Reset UJI gagal.');
    expect(wrapper.text()).not.toContain('State UJI direset.');
  });
});
