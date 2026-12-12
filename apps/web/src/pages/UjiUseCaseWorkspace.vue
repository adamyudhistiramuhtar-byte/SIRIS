<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AlertBanner from '../components/primitives/AlertBanner.vue';
import BaseButton from '../components/primitives/BaseButton.vue';
import BaseInput from '../components/primitives/BaseInput.vue';
import { ApiClient, ApiClientError } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';

type Row = Record<string, unknown>;
interface WorkbenchModel {
  ucId: string; title: string; mode: 'UJI'; capability: string; source: string; contractStatus: string;
  openDecisions: string[]; columns: string[]; rows: Row[]; viewOnly: boolean; rowCount: number;
  negativeCases: Array<{ caseId: string; description: string; expectedIssue: string | null }>;
}
interface ValidationResult {
  status: string; errorCount: number; warningCount: number; rowCount: number; fingerprint: string;
  issues: Array<{ id: string; severity: 'ERROR' | 'WARNING'; code: string; message: string; rowNumber?: number; field?: string; decisionStatus: string; diagnosticOrigin?: 'CURRENT_BATCH' | 'COMMITTED_SNAPSHOT' }>;
  structural_validation: string; scenario: string; selected_case: { case_id: string; description: string; expected_issue?: string } | null;
}

const route = useRoute();
const api = new ApiClient();
const model = ref<WorkbenchModel | null>(null);
const query = ref('');
const scenario = ref<'valid' | 'negative'>('valid');
const negativeCaseId = ref('');
const loading = ref(false);
const actionLoading = ref(false);
const error = ref('');
const validation = ref<ValidationResult | null>(null);
const selectedRow = ref<Row | null>(null);
const success = ref('');

const ucId = computed(() => String(route.meta.ucId ?? 'UC-XX'));
const importKind = computed<Record<string, string>>(() => ({
  'UC-01': 'EXPECTED', 'UC-02': 'COMMITMENT', 'UC-03': 'RECEIVING', 'UC-09': 'STOCK', 'UC-10': 'COUNT',
}));
const isImport = computed(() => Boolean(importKind.value[ucId.value]));
const roleHeaders = computed(() => {
  const role = sessionStore.state.role;
  const mode = sessionStore.state.mode;
  return {
    ...(role ? { 'X-SIRIS-UJI-Role': role } : {}),
    'X-SIRIS-UJI-Mode': mode,
  };
});
const filteredRows = computed(() => {
  const rows = model.value?.rows ?? [];
  const needle = query.value.trim().toLocaleLowerCase('id-ID');
  if (!needle) return rows;
  return rows.filter((row) => JSON.stringify(row).toLocaleLowerCase('id-ID').includes(needle));
});
const columns = computed(() => model.value?.columns ?? []);
const title = computed(() => String(route.meta.title ?? model.value?.title ?? 'UJI Workbench'));

function cell(value: unknown): string {
  if (value === null || value === undefined) return '— (null)';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

async function load(options: { preserveSuccess?: boolean } = {}): Promise<void> {
  loading.value = true;
  error.value = '';
  if (!options.preserveSuccess) success.value = '';
  validation.value = null;
  selectedRow.value = null;
  try {
    const response = await api.get<WorkbenchModel>(`/uji/workbench/${encodeURIComponent(ucId.value)}`, { headers: roleHeaders.value, responseFormat: 'envelope' });
    model.value = response.data;
    negativeCaseId.value = response.data.negativeCases[0]?.caseId ?? '';
  } catch (cause) {
    model.value = null;
    error.value = cause instanceof ApiClientError ? cause.message : 'Data UJI tidak dapat dimuat.';
  } finally {
    loading.value = false;
  }
}

async function runValidation(): Promise<void> {
  const kind = importKind.value[ucId.value];
  if (!kind) return;
  actionLoading.value = true;
  error.value = '';
  success.value = '';
  validation.value = null;
  try {
    const response = await api.post<ValidationResult>(`/uji/imports/${kind.toLowerCase()}/validate`, { scenario: scenario.value, negativeCaseId: negativeCaseId.value || undefined }, { headers: roleHeaders.value, responseFormat: 'envelope' });
    validation.value = response.data;
    success.value = `Validasi business UJI selesai; ${response.data.errorCount} error, ${response.data.warningCount} warning.`;
  } catch (cause) {
    error.value = cause instanceof ApiClientError ? cause.message : 'Validasi UJI gagal dijalankan.';
  } finally {
    actionLoading.value = false;
  }
}

async function resetUji(): Promise<void> {
  actionLoading.value = true;
  error.value = '';
  success.value = '';
  try {
    const response = await api.post<{ clearedAuditEvents: number }>('/uji/workbench/reset', { confirmation: 'RESET_UJI' }, { headers: roleHeaders.value, responseFormat: 'envelope' });
    success.value = `State UJI direset. ${response.data.clearedAuditEvents} event audit simulasi dihapus.`;
    await load({ preserveSuccess: true });
  } catch (cause) {
    error.value = cause instanceof ApiClientError ? cause.message : 'Reset UJI gagal.';
  } finally {
    actionLoading.value = false;
  }
}

watch(() => [ucId.value, sessionStore.state.role, sessionStore.state.activeWarehouseId, sessionStore.state.mode], () => load());
onMounted(load);
</script>

<template>
  <main
    class="uji-workspace"
    :aria-busy="loading || actionLoading"
  >
    <p
      v-if="loading"
      role="status"
      aria-live="polite"
      class="uji-workspace__loading"
    >
      Memuat dataset UJI…
    </p>
    <header class="uji-workspace__header">
      <div>
        <div class="uji-workspace__badges">
          <span class="badge badge--uc">{{ ucId }}</span>
          <span class="badge badge--uji">MODE UJI</span>
          <span
            v-if="model"
            class="badge"
          >{{ model.capability }}</span>
        </div>
        <h2>{{ title }}</h2>
        <p v-if="model">
          Sumber: {{ model.source }} · Kontrak: {{ model.contractStatus }} · {{ model.rowCount }} baris
        </p>
      </div>
      <BaseButton
        v-if="ucId === 'UC-15'"
        variant="secondary"
        :disabled="actionLoading"
        @click="resetUji"
      >
        {{ actionLoading ? 'Mereset…' : 'Reset dataset UJI' }}
      </BaseButton>
    </header>

    <AlertBanner
      v-if="error"
      variant="danger"
      title="Permintaan gagal"
    >
      {{ error }}
    </AlertBanner>
    <AlertBanner
      v-if="success"
      variant="success"
      title="Selesai"
    >
      {{ success }}
    </AlertBanner>
    <AlertBanner
      v-if="model"
      variant="info"
      title="Dataset sintetis UJI"
    >
      Data hanya untuk percobaan UJI. Sesi dan role pada aplikasi ini adalah konteks demo; API belum memakai autentikasi production. Mode ACTUAL tidak tersedia.
    </AlertBanner>
    <AlertBanner
      v-if="model?.openDecisions.length"
      variant="warning"
      title="Batas kontrak dan sumber"
    >
      <ul>
        <li
          v-for="item in model.openDecisions"
          :key="item"
        >
          {{ item }}
        </li>
      </ul>
    </AlertBanner>
    <AlertBanner
      v-if="model?.viewOnly"
      variant="warning"
      title="Hanya lihat"
    >
      Halaman ini tidak menyediakan aksi perubahan bisnis, upload, download, atau commit.
    </AlertBanner>
    <AlertBanner
      v-if="!loading && !error && model && model.rows.length === 0"
      variant="info"
      title="Belum ada data UJI"
    >
      Sumber dataset belum tersedia atau belum ada tindakan yang menghasilkan event.
    </AlertBanner>

    <section
      v-if="model && isImport"
      class="uji-workspace__panel"
      aria-label="Kontrol fixture impor UJI"
    >
      <h3>Fixture normalized UJI</h3>
      <label for="scenario">Skenario validasi</label>
      <select
        id="scenario"
        v-model="scenario"
      >
        <option value="valid">
          Fixture valid
        </option>
        <option value="negative">
          Skenario negatif dari fixture
        </option>
      </select>
      <label
        v-if="scenario === 'negative' && model.negativeCases.length"
        for="negative-case"
      >Kasus negatif</label>
      <select
        v-if="scenario === 'negative' && model.negativeCases.length"
        id="negative-case"
        v-model="negativeCaseId"
      >
        <option
          v-for="item in model.negativeCases"
          :key="item.caseId"
          :value="item.caseId"
        >
          {{ item.caseId }} — {{ item.description }} ({{ item.expectedIssue ?? 'expected belum ditetapkan' }})
        </option>
      </select>
      <p>Structural validation: belum dijalankan. Adapter structural PR #27 belum berada pada develop; layanan ini hanya memvalidasi business/reference untuk normalized fixture.</p>
      <BaseButton
        :disabled="actionLoading || loading"
        @click="runValidation"
      >
        {{ actionLoading ? 'Memvalidasi…' : 'Jalankan validasi UJI' }}
      </BaseButton>
    </section>

    <section
      v-if="validation"
      class="uji-workspace__panel"
      aria-live="polite"
    >
      <h3>Hasil validasi {{ validation.status }} — {{ validation.rowCount }} baris</h3>
      <p>{{ validation.errorCount }} error · {{ validation.warningCount }} warning · fingerprint {{ validation.fingerprint.slice(0, 16) }}…</p>
      <p>{{ validation.structural_validation }}</p>
      <p v-if="validation.selected_case">
        Skenario {{ validation.selected_case.case_id }}: {{ validation.selected_case.description }} (expected: {{ validation.selected_case.expected_issue ?? 'tidak ditetapkan' }})
      </p>
      <div
        v-if="validation.issues.length"
        class="uji-workspace__table-wrap"
      >
        <table>
          <thead><tr><th>Severity</th><th>Code</th><th>Baris</th><th>Field</th><th>Status aturan</th><th>Asal diagnosis</th><th>Pesan</th></tr></thead>
          <tbody>
            <tr
              v-for="issue in validation.issues"
              :key="issue.id"
            >
              <td>{{ issue.severity }}</td><td>{{ issue.code }}</td><td>{{ issue.rowNumber ?? '—' }}</td><td>{{ issue.field ?? '—' }}</td><td>{{ issue.decisionStatus }}</td><td>{{ issue.diagnosticOrigin ?? '—' }}</td><td>{{ issue.message }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else>
        Tidak ada business issue pada fixture ini. Ini bukan bukti structural validation atau integrasi runtime.
      </p>
    </section>

    <section
      v-if="model"
      class="uji-workspace__panel"
    >
      <div class="uji-workspace__toolbar">
        <h3>Data UJI</h3>
        <label class="uji-workspace__search">Cari pada baris
          <BaseInput
            v-model="query"
            placeholder="Ketik referensi, status, atau material"
          />
        </label>
        <span>{{ filteredRows.length }} / {{ model.rows.length }} baris</span>
      </div>
      <div
        v-if="filteredRows.length"
        class="uji-workspace__table-wrap"
      >
        <table>
          <thead>
            <tr>
              <th
                v-for="column in columns"
                :key="column"
              >
                {{ column }}
              </th><th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, index) in filteredRows"
              :key="String(row.row_number ?? row.id ?? index)"
              :class="{ 'is-selected': selectedRow === row }"
            >
              <td
                v-for="column in columns"
                :key="column"
              >
                {{ cell(row[column]) }}
              </td>
              <td>
                <button
                  type="button"
                  class="text-action"
                  @click="selectedRow = row"
                >
                  Lihat detail
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p
        v-else
        class="uji-workspace__empty"
      >
        Tidak ada baris yang cocok dengan pencarian.
      </p>
      <section
        v-if="selectedRow"
        class="uji-workspace__detail"
        aria-label="Detail baris terpilih"
      >
        <h4>Detail baris terpilih</h4>
        <dl>
          <template
            v-for="([key, value]) in Object.entries(selectedRow)"
            :key="key"
          >
            <dt>{{ key }}</dt><dd>{{ cell(value) }}</dd>
          </template>
        </dl>
      </section>
    </section>
  </main>
</template>

<style scoped>
.uji-workspace{display:flex;flex-direction:column;gap:1rem;color:#172b4d}.uji-workspace__loading{padding:.75rem 1rem;border-radius:.5rem;background:#eef5ff;color:#1649a0;font-weight:600}.uji-workspace__header,.uji-workspace__toolbar{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}.uji-workspace__header h2{margin:.45rem 0;font-size:1.5rem}.uji-workspace__header p,.uji-workspace__panel p{color:#536171;font-size:.875rem}.uji-workspace__badges{display:flex;gap:.4rem;flex-wrap:wrap}.badge{border-radius:.35rem;background:#f0f2f4;padding:.2rem .5rem;font-size:.75rem;font-weight:700}.badge--uc{background:#e6efff;color:#1649a0}.badge--uji{background:#fff2cc;color:#7a4f00}.uji-workspace__panel{padding:1rem;background:white;border:1px solid #d7dde5;border-radius:.65rem;display:flex;flex-direction:column;gap:.75rem}.uji-workspace__panel h3{margin:0;font-size:1rem}.uji-workspace__panel select{max-width:24rem;padding:.5rem;border:1px solid #b8c1cc;border-radius:.35rem}.uji-workspace__table-wrap{overflow:auto;max-width:100%}table{width:100%;border-collapse:collapse;font-size:.8rem}th,td{text-align:left;padding:.6rem;border-bottom:1px solid #e1e5eb;vertical-align:top;max-width:22rem;overflow-wrap:anywhere}th{background:#f7f8fa;font-weight:700}.is-selected{background:#eef5ff}.text-action{color:#1649a0;text-decoration:underline;font-weight:600}.uji-workspace__search{display:flex;align-items:center;gap:.5rem;min-width:min(100%,24rem)}.uji-workspace__empty{padding:1rem;background:#f7f8fa}.uji-workspace__detail{border-top:1px solid #d7dde5;padding-top:.75rem}.uji-workspace__detail h4{margin:.2rem 0 .75rem}.uji-workspace__detail dl{display:grid;grid-template-columns:minmax(8rem,1fr) 3fr;gap:.4rem}.uji-workspace__detail dt{font-weight:700}.uji-workspace__detail dd{margin:0;overflow-wrap:anywhere}@media(max-width:640px){.uji-workspace__search{width:100%;align-items:stretch;flex-direction:column}.uji-workspace__detail dl{grid-template-columns:1fr}.uji-workspace__detail dd{margin-bottom:.4rem}}
</style>
