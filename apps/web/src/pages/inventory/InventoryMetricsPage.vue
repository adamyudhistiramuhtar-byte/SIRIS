<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { AlertCircle, LoaderCircle, RefreshCw, TrendingUp } from 'lucide-vue-next';
import { ApiClientError, apiClient } from '../../shared/api/client';
import { sessionStore } from '../../shared/session/session-context';

interface IVarItem {
  material_id: string;
  i_var: string;
}
interface IVarExclusion {
  material_id: string;
  status: string;
}
interface IVarRun {
  run_id: string;
  cutoff_id: string;
  rule_version: string;
  items: IVarItem[];
  excluded: IVarExclusion[];
  insufficient_data: boolean;
}
interface IVarOk {
  ok: true;
  metric_version: string;
  runs: IVarRun[];
}
interface IVarFail {
  ok: false;
  code: string;
  run_id?: string;
  material_id?: string;
}
interface InventoryMetricsResponse {
  data_status: 'UJI';
  contract_status: 'PROPOSED';
  source_status: 'UJI_FIXTURE' | 'DB_DOMAIN';
  warehouse_id: string;
  open_decisions: string[];
}
type Response = (IVarOk | IVarFail) & InventoryMetricsResponse;

const warehouseId = computed(() => sessionStore.state.activeWarehouseId);
const data = ref<Response | null>(null);
const loading = ref(false);
const error = ref('');

const runs = computed<IVarRun[]>(() => (data.value && data.value.ok ? data.value.runs : []));

function messageFor(errorValue: unknown): string {
  if (errorValue instanceof ApiClientError && errorValue.statusCode === 403) return 'Akses metrik persediaan ditolak untuk role atau gudang sesi ini.';
  if (errorValue instanceof ApiClientError && errorValue.statusCode === 401) return 'Sesi berakhir. Masuk kembali untuk melihat metrik persediaan.';
  return 'Metrik persediaan UJI tidak dapat dimuat. Periksa koneksi API dan coba kembali.';
}

async function load() {
  if (!warehouseId.value) {
    data.value = null;
    error.value = 'Sesi tidak memiliki gudang aktif.';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const response = await apiClient.get<Response>('/inventory/metrics', {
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

watch(warehouseId, () => { void load(); });
onMounted(() => { void load(); });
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
            <span class="rounded bg-siris-info-bg px-2 py-0.5 text-xs font-bold text-siris-info">UC-14</span>
            <span class="rounded border border-siris-warning bg-siris-warning-bg px-2 py-0.5 text-xs font-semibold text-siris-warning">UJI — I-VAR per pasangan</span>
          </div>
          <h2 class="mt-3 text-xl font-semibold text-siris-ink">
            Metrik Persediaan
          </h2>
          <p class="mt-1 max-w-3xl text-sm text-siris-muted">
            I-VAR (physical quantity − system quantity) dihitung server-side per pasangan valid dari
            run rekonsiliasi UJI tersimpan. Setiap run ditampilkan terpisah; pasangan nonvalid tidak pernah ditampilkan
            sebagai nol dan pemilihan latest run belum diputuskan.
          </p>
        </div>
        <button
          type="button"
          class="inline-flex min-h-11 items-center gap-2 rounded border border-siris-border px-4 text-sm font-semibold disabled:opacity-50"
          :disabled="loading"
          @click="load"
        >
          <LoaderCircle
            v-if="loading"
            class="h-4 w-4 animate-spin"
          />
          <RefreshCw
            v-else
            class="h-4 w-4"
          />
          Muat ulang
        </button>
      </header>

      <div
        class="rounded border border-siris-border bg-siris-canvas p-3 text-xs text-siris-muted"
        data-testid="metrics-filter-status"
      >
        <span class="font-semibold text-siris-ink">Filter:</span>
        gudang aktif dari konteks sesi. Filter periode belum tersedia pada API metrik
        (SOURCE REQUIRED) sehingga tidak ditampilkan sebagai kontrol yang dapat dipakai.
      </div>

      <div
        role="note"
        class="rounded border border-siris-warning bg-siris-warning-bg p-3 text-xs text-siris-warning"
      >
        I-EXACT, I-COVER, dan I-REPEAT belum tersedia dari API metrik UJI. Halaman ini hanya
        menampilkan I-VAR yang benar-benar dihitung server-side.
      </div>

      <div
        v-if="error"
        role="alert"
        class="flex items-start gap-2 rounded border border-siris-danger bg-siris-danger-bg p-3 text-sm text-siris-danger"
      >
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />{{ error }}
      </div>
      <div
        v-else-if="loading && !data"
        role="status"
        class="flex items-center gap-2 rounded bg-siris-canvas p-4 text-sm text-siris-muted"
      >
        <LoaderCircle class="h-4 w-4 animate-spin" /> Menghitung I-VAR UJI di server…
      </div>

      <template v-else-if="data">
        <div
          v-if="!data.ok"
          role="alert"
          class="rounded border border-siris-danger bg-siris-danger-bg p-3 text-sm text-siris-danger"
        >
          Fixture metrik ditolak engine dengan kode <strong>{{ data.code }}</strong>
          <span v-if="data.run_id"> pada run {{ data.run_id }}</span>
          <span v-if="data.material_id"> (material {{ data.material_id }})</span>. Tidak ada angka yang ditampilkan.
        </div>

        <template v-else>
          <dl class="grid gap-3 text-sm sm:grid-cols-3">
            <div class="rounded bg-siris-canvas p-3">
              <dt class="text-xs text-siris-muted">
                Versi aturan
              </dt>
              <dd class="mt-1 font-medium">
                {{ data.metric_version }}
              </dd>
            </div>
            <div class="rounded bg-siris-canvas p-3">
              <dt class="text-xs text-siris-muted">
                Jumlah run
              </dt>
              <dd class="mt-1 font-medium">
                {{ runs.length }}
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

          <p
            v-if="runs.length === 0"
            role="status"
            class="rounded border border-dashed border-siris-border bg-siris-canvas p-4 text-sm text-siris-muted"
          >
            Belum ada run rekonsiliasi pada fixture ini.
          </p>

          <article
            v-for="run in runs"
            :key="run.run_id"
            class="space-y-3 rounded-lg border border-siris-border p-4"
          >
            <header class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-sm font-semibold text-siris-ink">
                  Run {{ run.run_id }}
                </h2>
                <p class="text-xs text-siris-muted">
                  Cutoff {{ run.cutoff_id }} · {{ run.rule_version }}
                </p>
              </div>
              <TrendingUp
                class="h-4 w-4 text-siris-muted"
                aria-hidden="true"
              />
            </header>

            <p
              v-if="run.insufficient_data"
              class="rounded border border-siris-warning bg-siris-warning-bg p-3 text-xs text-siris-warning"
            >
              Tidak ada pasangan valid pada run ini; data dianggap tidak cukup, bukan nol.
            </p>

            <div class="grid gap-4 md:grid-cols-2">
              <div>
                <h3 class="mb-2 text-xs font-semibold uppercase text-siris-muted">
                  I-VAR pasangan valid
                </h3>
                <div
                  v-if="run.items.length === 0"
                  class="rounded border border-dashed border-siris-border p-3 text-xs text-siris-muted"
                >
                  Tidak ada pasangan valid.
                </div>
                <table
                  v-else
                  class="min-w-full text-left text-sm"
                >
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
                        I-VAR
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="item in run.items"
                      :key="item.material_id"
                      class="border-t border-siris-border"
                    >
                      <td class="px-3 py-2 font-mono text-xs">
                        {{ item.material_id }}
                      </td>
                      <td class="px-3 py-2 font-semibold">
                        {{ item.i_var }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div>
                <h3 class="mb-2 text-xs font-semibold uppercase text-siris-muted">
                  Dikecualikan (tanpa I-VAR)
                </h3>
                <div
                  v-if="run.excluded.length === 0"
                  class="rounded border border-dashed border-siris-border p-3 text-xs text-siris-muted"
                >
                  Tidak ada pasangan yang dikecualikan.
                </div>
                <table
                  v-else
                  class="min-w-full text-left text-sm"
                >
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
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="exclusion in run.excluded"
                      :key="exclusion.material_id"
                      class="border-t border-siris-border"
                    >
                      <td class="px-3 py-2 font-mono text-xs">
                        {{ exclusion.material_id }}
                      </td>
                      <td class="px-3 py-2">
                        {{ exclusion.status }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </article>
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
