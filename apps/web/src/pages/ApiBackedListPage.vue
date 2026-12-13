<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { LoaderCircle, RefreshCw, Search } from 'lucide-vue-next';
import { apiClient, ApiClientError } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';

type Row = Record<string, unknown>;
const route = useRoute();
const items = ref<Row[]>([]);
const loading = ref(false);
const error = ref('');
const query = ref('');
const apiPath = computed(() => String(route.meta.apiPath ?? ''));
const pageTitle = computed(() => String(route.meta.title ?? 'Daftar Data UJI'));
const warehouseId = computed(() => sessionStore.state.activeWarehouseId);
const columns = computed(() => (items.value[0] ? Object.keys(items.value[0]) : []));

const COLUMN_LABELS: Record<string, string> = {
  notification_id: 'ID notifikasi',
  category: 'Kategori',
  inbound_id: 'ID inbound',
  warehouse_id: 'ID gudang',
  severity: 'Tingkat',
  message: 'Pesan',
  source: 'Sumber',
  data_status: 'Status data',
  as_of: 'Per tanggal',
  status: 'Status',
  created_at: 'Dibuat pada',
  work_order_ref: 'Referensi WO',
  material_code: 'Kode material',
  material_name: 'Nama material',
  quantity: 'Kuantitas',
  uom: 'Satuan',
};

// Kolom tanpa kamus tetap terbaca: snake_case diubah menjadi kalimat dengan "id" ditulis ID.
function columnLabel(column: string): string {
  const known = COLUMN_LABELS[column];
  if (known) return known;
  const words = column.split('_').map((word) => (word === 'id' ? 'ID' : word));
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function cell(value: unknown, column: string): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  if (column.endsWith('_at') && typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' });
    }
  }
  return String(value);
}

const filtered = computed(() => {
  const term = query.value.trim().toLowerCase();
  if (!term) return items.value;
  return items.value.filter((row) =>
    columns.value.some((column) => cell(row[column], column).toLowerCase().includes(term)),
  );
});

async function load(): Promise<void> {
  if (!apiPath.value || !warehouseId.value) {
    items.value = [];
    error.value = 'Rute atau gudang aktif belum tersedia.';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const response = await apiClient.get<{ items: Row[] }>(apiPath.value, {
      params: { warehouse_id: warehouseId.value, mode: 'UJI' },
      responseFormat: 'envelope',
    });
    items.value = response.data.items ?? [];
  } catch (cause) {
    items.value = [];
    if (cause instanceof ApiClientError && cause.statusCode === 403) {
      error.value = 'Akses ditolak untuk role atau gudang sesi ini.';
    } else if (cause instanceof ApiClientError && cause.statusCode === 401) {
      error.value = 'Sesi berakhir. Masuk kembali untuk memuat data.';
    } else {
      error.value = 'Data tidak dapat dimuat dari API.';
    }
  } finally {
    loading.value = false;
  }
}

watch([apiPath, warehouseId], () => { void load(); });
onMounted(() => { void load(); });
</script>

<template>
  <section
    class="mx-auto w-full max-w-6xl space-y-4"
    :aria-busy="loading"
  >
    <header class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div class="flex items-center gap-2">
          <span class="rounded bg-siris-info-bg px-2 py-0.5 text-xs font-bold text-siris-info">UJI</span>
          <span class="rounded border border-siris-warning bg-siris-warning-bg px-2 py-0.5 text-xs font-semibold text-siris-warning">CANDIDATE</span>
        </div>
        <h2 class="mt-3 text-xl font-semibold text-siris-ink">
          {{ pageTitle }}
        </h2>
        <p class="mt-1 max-w-3xl text-sm text-siris-muted">
          Data UJI CANDIDATE dibaca langsung dari API untuk gudang aktif. Tidak ada data ACTUAL
          atau data simulasi yang disajikan sebagai data operasional mitra.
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
      class="rounded border border-siris-danger bg-siris-danger-bg p-3 text-sm text-siris-danger"
    >
      {{ error }}
    </div>

    <div
      v-else-if="loading && items.length === 0"
      role="status"
      class="flex items-center gap-2 rounded bg-siris-canvas p-4 text-sm text-siris-muted"
    >
      <LoaderCircle class="h-4 w-4 animate-spin" /> Memuat data dari API…
    </div>

    <div
      v-else
      class="space-y-3 rounded border border-siris-border bg-siris-card p-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <label class="flex min-w-56 flex-1 items-center gap-2 text-sm font-medium text-siris-ink">
          <Search
            class="h-4 w-4 text-siris-muted"
            aria-hidden="true"
          />
          <span class="sr-only">Cari data</span>
          <input
            v-model="query"
            type="search"
            placeholder="Cari pada semua kolom…"
            class="min-h-11 w-full rounded border border-siris-border px-3 text-sm"
          >
        </label>
        <p class="text-xs text-siris-muted">
          {{ filtered.length }} dari {{ items.length }} baris
        </p>
      </div>

      <div
        v-if="items.length === 0"
        role="status"
        class="rounded border border-dashed border-siris-border bg-siris-canvas p-4 text-sm text-siris-muted"
      >
        Belum ada data UJI pada gudang ini.
      </div>
      <div
        v-else-if="filtered.length === 0"
        role="status"
        class="rounded border border-dashed border-siris-border bg-siris-canvas p-4 text-sm text-siris-muted"
      >
        Tidak ada baris yang cocok dengan pencarian.
      </div>
      <div
        v-else
        class="overflow-x-auto rounded border border-siris-border"
        tabindex="0"
        role="region"
        :aria-label="pageTitle"
      >
        <table class="min-w-full border-collapse text-left text-xs">
          <caption class="sr-only">
            {{ pageTitle }} (data UJI)
          </caption>
          <thead>
            <tr>
              <th
                v-for="column in columns"
                :key="column"
                scope="col"
                class="border-b border-siris-border bg-siris-canvas p-2 font-semibold capitalize"
              >
                {{ columnLabel(column) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, index) in filtered"
              :key="String(row.id ?? row.notification_id ?? row.run_id ?? index)"
              class="border-b border-siris-border last:border-b-0"
            >
              <td
                v-for="column in columns"
                :key="column"
                class="p-2 align-top"
              >
                {{ cell(row[column], column) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
