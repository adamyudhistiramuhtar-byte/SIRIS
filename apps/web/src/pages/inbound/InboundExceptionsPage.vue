<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { AlertCircle, LoaderCircle, RefreshCw } from 'lucide-vue-next';
import { ApiClientError, apiClient } from '../../shared/api/client';
import { sessionStore } from '../../shared/session/session-context';

interface ExceptionItem {
  inbound_id: string;
  is_final: boolean;
  final_exceptions: string[];
  open_overdue: boolean;
}
interface ExceptionSummary {
  total: number;
  final: number;
  open: number;
  delivery_delay: string[];
  quantity_mismatch: string[];
  open_overdue: string[];
}
interface ExceptionResponse {
  items: ExceptionItem[];
  summary: ExceptionSummary;
  as_of: string;
  warehouse_id: string;
  data_status: 'UJI';
  contract_status: 'PROPOSED';
  open_decisions: string[];
}

const warehouseId = computed(() => sessionStore.state.activeWarehouseId);
const data = ref<ExceptionResponse | null>(null);
const loading = ref(false);
const error = ref('');

function messageFor(errorValue: unknown): string {
  if (errorValue instanceof ApiClientError) {
    if (errorValue.statusCode === 403) return 'Akses exception inbound ditolak untuk role atau gudang sesi ini.';
    if (errorValue.statusCode === 401) return 'Sesi berakhir. Masuk kembali untuk memuat exception inbound.';
    return `${errorValue.message} (kode ${errorValue.code})`;
  }
  return 'Exception inbound UJI tidak dapat dimuat. Periksa koneksi API dan coba kembali.';
}

async function load() {
  if (!warehouseId.value || loading.value) {
    if (!warehouseId.value) error.value = 'Sesi tidak memiliki gudang aktif.';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const response = await apiClient.get<ExceptionResponse>('/inbound/exceptions', {
      params: { warehouse_id: warehouseId.value, mode: 'UJI' },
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
            <span class="rounded bg-siris-info-bg px-2 py-0.5 text-xs font-bold text-siris-info">UC-04</span>
            <span class="rounded border border-siris-warning bg-siris-warning-bg px-2 py-0.5 text-xs font-semibold text-siris-warning">PROPOSED</span>
          </div>
          <h2 class="mt-3 text-xl font-semibold text-siris-ink">
            Exception Inbound
          </h2>
          <p class="mt-1 max-w-3xl text-sm text-siris-muted">
            Memisahkan delivery delay dan quantity mismatch yang sudah final dari overdue terbuka.
            Inbound parsial tanpa penutup sah tidak dihitung final. Nilai OD-06 ditandai sebagai
            keputusan terbuka.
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
          {{ loading ? 'Memuat…' : 'Muat ulang' }}
        </button>
      </header>

      <div
        v-if="error"
        role="alert"
        class="flex items-start gap-2 rounded border border-siris-danger bg-siris-danger-bg p-3 text-sm text-siris-danger"
      >
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />{{ error }}
      </div>

      <template v-if="data">
        <dl class="grid gap-3 text-sm sm:grid-cols-4">
          <div class="rounded bg-siris-canvas p-3">
            <dt class="text-xs text-siris-muted">
              Total inbound
            </dt>
            <dd class="mt-1 text-lg font-semibold">
              {{ data.summary.total }}
            </dd>
          </div>
          <div class="rounded bg-siris-canvas p-3">
            <dt class="text-xs text-siris-muted">
              Final
            </dt>
            <dd class="mt-1 text-lg font-semibold">
              {{ data.summary.final }}
            </dd>
          </div>
          <div class="rounded bg-siris-canvas p-3">
            <dt class="text-xs text-siris-muted">
              Terbuka
            </dt>
            <dd class="mt-1 text-lg font-semibold">
              {{ data.summary.open }}
            </dd>
          </div>
          <div class="rounded bg-siris-canvas p-3">
            <dt class="text-xs text-siris-muted">
              Per tanggal
            </dt>
            <dd class="mt-1 font-mono text-xs">
              {{ data.as_of }}
            </dd>
          </div>
        </dl>

        <div class="flex flex-wrap gap-2 text-xs">
          <span class="rounded border border-siris-border bg-siris-canvas px-3 py-1">Delivery delay: {{ data.summary.delivery_delay.length }}</span>
          <span class="rounded border border-siris-border bg-siris-canvas px-3 py-1">Quantity mismatch: {{ data.summary.quantity_mismatch.length }}</span>
          <span class="rounded border border-siris-border bg-siris-canvas px-3 py-1">Overdue terbuka: {{ data.summary.open_overdue.length }}</span>
        </div>

        <div
          v-if="data.items.length === 0"
          class="rounded border border-dashed border-siris-border bg-siris-canvas p-4 text-sm text-siris-muted"
        >
          Belum ada referensi inbound pada gudang ini.
        </div>
        <div
          v-else
          class="overflow-x-auto rounded border border-siris-border"
        >
          <table class="min-w-full text-left text-sm">
            <caption class="sr-only">
              Evaluasi exception inbound UJI
            </caption>
            <thead class="bg-siris-canvas text-xs uppercase text-siris-muted">
              <tr>
                <th
                  scope="col"
                  class="px-3 py-2"
                >
                  Inbound
                </th>
                <th
                  scope="col"
                  class="px-3 py-2"
                >
                  Final
                </th>
                <th
                  scope="col"
                  class="px-3 py-2"
                >
                  Exception final
                </th>
                <th
                  scope="col"
                  class="px-3 py-2"
                >
                  Overdue terbuka
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in data.items"
                :key="item.inbound_id"
                class="border-t border-siris-border"
              >
                <td class="px-3 py-2 font-mono text-xs">
                  {{ item.inbound_id }}
                </td>
                <td class="px-3 py-2 font-semibold">
                  {{ item.is_final ? 'Ya' : 'Belum' }}
                </td>
                <td class="px-3 py-2">
                  {{ item.final_exceptions.length ? item.final_exceptions.join(', ') : '—' }}
                </td>
                <td class="px-3 py-2">
                  {{ item.open_overdue ? 'Ya' : 'Tidak' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <ul class="list-inside list-disc rounded border border-siris-warning bg-siris-warning-bg p-3 text-xs text-siris-warning">
          <li
            v-for="decision in data.open_decisions"
            :key="decision"
          >
            {{ decision }}
          </li>
        </ul>
      </template>
    </section>
  </div>
</template>
