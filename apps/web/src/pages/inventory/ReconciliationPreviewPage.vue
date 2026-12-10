<script setup lang="ts">
import { computed, ref } from 'vue';
import { AlertCircle, GitCompare, LoaderCircle } from 'lucide-vue-next';
import { ApiClientError, apiClient } from '../../shared/api/client';
import { sessionStore } from '../../shared/session/session-context';
import { canPerformAction } from '../../shared/access/access-matrix';

interface ReconciliationLine {
  material_id: string;
  status: string;
  variance: string | null;
  system_quantity: string | null;
  physical_quantity: string | null;
  stock_uom: string | null;
  count_uom: string | null;
}
interface ReconciliationOk {
  ok: true;
  rule_version: string;
  lines: ReconciliationLine[];
}
interface ReconciliationFail {
  ok: false;
  code: string;
  material_id?: string;
}
interface ReconciliationResponse {
  data_status: 'UJI';
  contract_status: 'PROPOSED';
  source_status: 'UJI_FIXTURE';
  warehouse_id: string;
  cutoff_id: string;
  open_decisions: string[];
}
type Response = (ReconciliationOk | ReconciliationFail) & ReconciliationResponse;

const warehouseId = computed(() => sessionStore.state.activeWarehouseId);
const data = ref<Response | null>(null);
const loading = ref(false);
const error = ref('');

const lines = computed<ReconciliationLine[]>(() => (data.value && data.value.ok ? data.value.lines : []));
const summary = computed(() => {
  const counts: Record<string, number> = {};
  for (const line of lines.value) counts[line.status] = (counts[line.status] ?? 0) + 1;
  return Object.entries(counts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([status, count]) => ({ status, count }));
});

function messageFor(errorValue: unknown): string {
  if (errorValue instanceof ApiClientError) {
    if (errorValue.statusCode === 403) return 'Akses rekonsiliasi ditolak untuk role atau gudang sesi ini.';
    if (errorValue.statusCode === 401) return 'Sesi berakhir. Masuk kembali untuk memuat pratinjau rekonsiliasi.';
    if (errorValue.code === 'SOURCE_REQUIRED') return `${errorValue.message} Lengkapi master material UJI terlebih dahulu.`;
    return `${errorValue.message} (kode ${errorValue.code})`;
  }
  return 'Pratinjau rekonsiliasi UJI tidak dapat dimuat. Periksa koneksi API dan coba kembali.';
}

async function loadPreview() {
  if (!canPerformAction(sessionStore.state.role, 'UC-12', 'view', sessionStore.state.mode)) {
    error.value = 'Role ini tidak berhak melihat pratinjau rekonsiliasi.';
    return;
  }
  if (!warehouseId.value || loading.value) {
    if (!warehouseId.value) error.value = 'Sesi tidak memiliki gudang aktif.';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const response = await apiClient.get<Response>('/inventory/reconciliation', {
      params: { warehouse_id: warehouseId.value },
      responseFormat: 'envelope',
    });
    data.value = response.data;
  } catch (cause) {
    data.value = null;
    error.value = messageFor(cause);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div
    class="mx-auto w-full max-w-6xl space-y-6"
    :aria-busy="loading"
  >
    <section class="space-y-5 rounded-lg border border-siris-border bg-siris-card p-5 sm:p-6">
      <header class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <span class="rounded bg-siris-info-bg px-2 py-0.5 text-xs font-bold text-siris-info">UC-12</span>
            <span class="rounded border border-siris-border-strong bg-siris-canvas px-2 py-0.5 text-xs font-semibold text-siris-ink">Hanya lihat (UJI)</span>
            <span class="rounded border border-siris-warning bg-siris-warning-bg px-2 py-0.5 text-xs font-semibold text-siris-warning">PROPOSED</span>
          </div>
          <h2 class="mt-3 text-xl font-semibold text-siris-ink">
            Rekonsiliasi Stok
          </h2>
          <p class="mt-1 max-w-3xl text-sm text-siris-muted">
            Membandingkan satu snapshot stok sistem dengan satu sesi hitung fisik pada cutoff yang sama.
            Pratinjau ini dimuat on-demand dari fixture UJI, tidak menyimpan run, dan tidak memilih
            latest run. Halaman ini hanya lihat; eksekusi rekonsiliasi belum disetujui.
          </p>
        </div>
        <button
          type="button"
          class="inline-flex min-h-11 items-center gap-2 rounded bg-siris-primary px-4 py-2 text-sm font-semibold text-[var(--button-primary-fg)] disabled:opacity-50"
          :disabled="loading"
          @click="loadPreview"
        >
          <LoaderCircle
            v-if="loading"
            class="h-4 w-4 animate-spin"
          />
          <GitCompare
            v-else
            class="h-4 w-4"
          />
          {{ loading ? 'Memuat…' : 'Muat pratinjau rekonsiliasi' }}
        </button>
      </header>

      <div
        v-if="error"
        role="alert"
        class="flex items-start gap-2 rounded border border-siris-danger bg-siris-danger-bg p-3 text-sm text-siris-danger"
      >
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />{{ error }}
      </div>

      <p
        v-if="!data && !error && !loading"
        role="status"
        class="rounded border border-dashed border-siris-border bg-siris-canvas p-4 text-sm text-siris-muted"
      >
        Belum ada hasil. Muat pratinjau untuk melihat perbandingan pada fixture UJI.
      </p>

      <template v-if="data">
        <div
          v-if="!data.ok"
          role="alert"
          class="rounded border border-siris-danger bg-siris-danger-bg p-3 text-sm text-siris-danger"
        >
          Rekonsiliasi ditolak engine dengan kode <strong>{{ data.code }}</strong>
          <span v-if="data.material_id"> (material {{ data.material_id }})</span>. Tidak ada angka yang ditampilkan.
        </div>

        <template v-else>
          <dl class="grid gap-3 text-sm sm:grid-cols-3">
            <div class="rounded bg-siris-canvas p-3">
              <dt class="text-xs text-siris-muted">
                Versi aturan
              </dt>
              <dd class="mt-1 font-medium">
                {{ data.rule_version }}
              </dd>
            </div>
            <div class="rounded bg-siris-canvas p-3">
              <dt class="text-xs text-siris-muted">
                Cutoff
              </dt>
              <dd class="mt-1 font-mono text-xs">
                {{ data.cutoff_id }}
              </dd>
            </div>
            <div class="rounded bg-siris-canvas p-3">
              <dt class="text-xs text-siris-muted">
                Sumber
              </dt>
              <dd class="mt-1 font-medium">
                {{ data.source_status }}
              </dd>
            </div>
          </dl>

          <div class="flex flex-wrap gap-2">
            <span
              v-for="item in summary"
              :key="item.status"
              class="rounded border border-siris-border bg-siris-canvas px-3 py-1 text-xs font-semibold text-siris-ink"
            >{{ item.status }}: {{ item.count }}</span>
          </div>

          <div
            v-if="lines.length === 0"
            role="status"
            class="rounded border border-dashed border-siris-border bg-siris-canvas p-4 text-sm text-siris-muted"
          >
            Tidak ada pasangan material untuk dibandingkan pada fixture ini.
          </div>
          <div
            v-else
            class="overflow-x-auto rounded border border-siris-border"
          >
            <table class="min-w-full text-left text-sm">
              <caption class="sr-only">
                Baris hasil rekonsiliasi UJI
              </caption>
              <thead class="bg-siris-canvas text-xs uppercase text-siris-muted">
                <tr>
                  <th
                    scope="col"
                    class="px-3 py-2"
                  >
                    Material
                  </th>
                  <th
                    scope="col"
                    class="px-3 py-2"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    class="px-3 py-2"
                  >
                    Sistem
                  </th>
                  <th
                    scope="col"
                    class="px-3 py-2"
                  >
                    Fisik
                  </th>
                  <th
                    scope="col"
                    class="px-3 py-2"
                  >
                    Variance
                  </th>
                  <th
                    scope="col"
                    class="px-3 py-2"
                  >
                    UOM
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="line in lines"
                  :key="line.material_id"
                  class="border-t border-siris-border"
                >
                  <td class="px-3 py-3 font-mono text-xs">
                    {{ line.material_id }}
                  </td>
                  <td class="px-3 py-3 font-semibold">
                    {{ line.status }}
                  </td>
                  <td class="px-3 py-3">
                    {{ line.system_quantity ?? '—' }}
                  </td>
                  <td class="px-3 py-3">
                    {{ line.physical_quantity ?? '—' }}
                  </td>
                  <td class="px-3 py-3 font-semibold">
                    {{ line.variance ?? '—' }}
                  </td>
                  <td class="px-3 py-3">
                    {{ line.stock_uom ?? line.count_uom ?? '—' }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <section class="space-y-2">
          <h2 class="text-sm font-semibold text-siris-ink">
            Keputusan yang masih terbuka
          </h2>
          <ul class="list-inside list-disc space-y-1 rounded border border-siris-warning bg-siris-warning-bg p-3 text-xs text-siris-warning">
            <li
              v-for="decision in data.open_decisions"
              :key="decision"
            >
              {{ decision }}
            </li>
          </ul>
        </section>
      </template>
    </section>
  </div>
</template>
