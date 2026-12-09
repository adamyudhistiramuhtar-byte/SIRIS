<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { AlertCircle, CheckCircle2, CircleHelp, LoaderCircle, TriangleAlert } from 'lucide-vue-next';
import { ApiClientError, apiClient } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';

type ImportKind = 'EXPECTED' | 'COMMITMENT' | 'RECEIVING' | 'STOCK' | 'COUNT';
type BatchStatus = 'STAGED' | 'PREVIEW_READY' | 'COMMITTED' | 'CANCELLED';
type ImportHistoryItem = {
  batch_id: string;
  kind: ImportKind;
  warehouse_id: string;
  mode: 'UJI';
  status: BatchStatus;
  preview_state: 'VALID' | 'INVALID' | null;
  row_count: number;
  source_reference: string;
  created_at: string;
};
type PreviewIssue = {
  id: string;
  code: string;
  severity: 'ERROR' | 'WARNING';
  message: string;
  rowNumbers?: number[];
  row_numbers?: number[];
  field?: string;
};
type PersistedPreview = {
  batch_id: string;
  status: 'VALID' | 'INVALID';
  status_contract_status: 'PROPOSED';
  error_count: number;
  warning_count: number;
  row_count: number;
  issues: PreviewIssue[];
  normalized_rows: Array<{ row_number: number; component: string; normalized: Record<string, unknown> }>;
  fingerprint: string;
  validation_version: string;
  reference_snapshot_hash: string;
  reference_revision: null;
  reference_revision_status: 'SOURCE REQUIRED';
  audit_event_status: 'RECORDED' | 'SOURCE REQUIRED';
  commit_enabled: false;
  preview_expires_at: string;
};

const session = computed(() => sessionStore.state);
const route = useRoute();
const useCaseId = computed(() => route.meta.ucId as string);
const pageTitle = computed(() => route.meta.title as string);

const kindLabel: Record<ImportKind, string> = {
  EXPECTED: 'Referensi inbound',
  COMMITMENT: 'Janji supplier',
  RECEIVING: 'Penerimaan inbound',
  STOCK: 'Saldo stok',
  COUNT: 'Hasil hitung fisik',
};

const allowedKinds = computed<ImportKind[]>(() =>
  session.value.role === 'PURCHASING'
    ? ['EXPECTED', 'COMMITMENT']
    : session.value.role === 'WAREHOUSE'
      ? ['RECEIVING', 'STOCK', 'COUNT']
      : [],
);
const selectedKind = ref<ImportKind>('EXPECTED');
const kindOptions = computed<ImportKind[]>(() => allowedKinds.value);
const effectiveKind = computed<ImportKind>(() =>
  kindOptions.value.find((value) => value === selectedKind.value) ?? kindOptions.value[0] ?? 'EXPECTED',
);

const warehouse = computed(() =>
  session.value.warehouses.find((item) => item.id === session.value.activeWarehouseId) ?? null,
);
const items = ref<ImportHistoryItem[]>([]);
const historyLoading = ref(false);
const historyError = ref('');
const historyLoaded = ref(false);
const selectedBatchId = ref<string | null>(null);
const result = ref<PersistedPreview | null>(null);
const running = ref(false);
const errorMessage = ref('');
const successMessage = ref('');

const kindOptionsList = computed<{ value: ImportKind; label: string }[]>(() =>
  kindOptions.value.map((value) => ({ value, label: kindLabel[value] })),
);
const runnableBatches = computed<ImportHistoryItem[]>(() =>
  items.value.filter((item) => item.status === 'STAGED'),
);
const selectedRunnableBatch = computed<ImportHistoryItem | null>(() =>
  runnableBatches.value.find((item) => item.batch_id === selectedBatchId.value) ?? null,
);
const displayedIssues = computed(() => result.value?.issues ?? []);
const normalizedRows = computed(() => result.value?.normalized_rows ?? []);
const normalizedColumns = computed(() => {
  const columns = new Set<string>();
  for (const row of normalizedRows.value) {
    for (const key of Object.keys(row.normalized)) columns.add(key);
  }
  return [...columns];
});

function formatValue(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function validationError(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.statusCode === 403) return 'Akses validasi ditolak untuk role atau gudang pada sesi ini.';
    if (error.statusCode === 401) return 'Sesi berakhir. Masuk kembali sebelum menjalankan validasi.';
    if (error.statusCode === 404) return 'Batch tidak ditemukan atau bukan milik sesi ini.';
    if (error.code === 'BATCH_STATE_INVALID') return 'Batch tidak dapat divalidasi pada status saat ini.';
    if (error.code === 'PREVIEW_EXPIRED') return 'Preview kedaluwarsa. Batch dapat divalidasi ulang setelah validasi baru.';
    if (error.code === 'SOURCE_REQUIRED') return `${error.message} Sumber referensi UJI belum tersedia pada tahap ini.`;
    if (error.outcome === 'unknown') {
      return 'Hasil validasi belum dapat dipastikan. Jangan mencoba kembali secara otomatis; periksa status batch terlebih dahulu.';
    }
    return `${error.message} (kode ${error.code})`;
  }
  return 'Validasi UJI tidak dapat dijalankan. Periksa koneksi API dan coba kembali.';
}

async function loadHistory(): Promise<void> {
  if (!warehouse.value) {
    historyError.value = 'Sesi tidak memiliki gudang aktif.';
    return;
  }
  historyLoading.value = true;
  historyError.value = '';
  historyLoaded.value = false;
  try {
    const response = await apiClient.get<{ items: ImportHistoryItem[] }>('/imports', {
      params: { kind: effectiveKind.value, warehouse_id: warehouse.value.id, limit: 50 },
      responseFormat: 'envelope',
    });
    items.value = response.data.items;
    historyLoaded.value = true;
    if (!items.value.some((item) => item.batch_id === selectedBatchId.value)) {
      selectedBatchId.value = runnableBatches.value.length > 0 ? runnableBatches.value[0].batch_id : null;
    }
  } catch (error) {
    historyError.value = validationError(error);
  } finally {
    historyLoading.value = false;
  }
}

async function runValidation(): Promise<void> {
  const batch = selectedRunnableBatch.value;
  if (!batch || running.value) return;
  running.value = true;
  errorMessage.value = '';
  successMessage.value = '';
  result.value = null;
  try {
    await apiClient.post<PersistedPreview>(`/imports/${encodeURIComponent(batch.batch_id)}/validation`, undefined, { responseFormat: 'envelope' });
    const response = await apiClient.get<PersistedPreview>(`/imports/${encodeURIComponent(batch.batch_id)}/preview`, { responseFormat: 'envelope' });
    result.value = response.data;
    successMessage.value = 'Validasi UJI selesai dan preview tersimpan dibaca kembali dari PostgreSQL UJI.';
  } catch (error) {
    errorMessage.value = validationError(error);
  } finally {
    running.value = false;
  }
}

watch(
  () => [session.value.activeWarehouseId, effectiveKind.value] as const,
  () => {
    result.value = null;
    errorMessage.value = '';
    successMessage.value = '';
    selectedBatchId.value = null;
    void loadHistory();
  },
);

onMounted(() => {
  void loadHistory();
});
</script>

<template>
  <main
    class="mx-auto w-full max-w-6xl space-y-6"
    :aria-busy="running"
  >
    <section class="rounded-lg border border-siris-border bg-white p-5 sm:p-6 space-y-5">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <span class="rounded bg-siris-info-bg px-2 py-0.5 text-xs font-bold text-siris-info">{{ useCaseId }}</span>
            <span class="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">UJI — validasi internal</span>
            <span class="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-siris-ink">PROPOSED</span>
          </div>
          <h2 class="mt-3 text-xl font-semibold text-siris-ink">
            {{ pageTitle }}
          </h2>
          <p class="mt-1 max-w-3xl text-sm text-siris-muted">
            Jalankan validasi internal batch impor UJI yang sudah tersimpan, lalu baca preview tersimpan dari
            penyimpanan PostgreSQL UJI. Halaman ini tidak menulis batch dan tidak memicu commit.
          </p>
        </div>
        <div class="rounded border border-siris-border bg-slate-50 px-3 py-2 text-sm">
          <div><span class="text-siris-muted">Mode:</span> <strong>UJI</strong></div>
          <div><span class="text-siris-muted">Gudang sesi:</span> <strong>{{ warehouse?.code ?? 'Tidak tersedia' }}</strong></div>
        </div>
      </div>

      <dl class="grid gap-3 rounded border border-siris-border bg-slate-50 p-4 text-sm sm:grid-cols-3">
        <div>
          <dt class="text-xs text-siris-muted">
            Referensi snapshot
          </dt>
          <dd class="mt-1 font-medium">
            {{ result?.reference_revision_status ?? 'SOURCE REQUIRED' }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-siris-muted">
            Status kontrak
          </dt>
          <dd class="mt-1 font-medium">
            {{ result?.status_contract_status ?? 'PROPOSED' }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-siris-muted">
            Event audit
          </dt>
          <dd class="mt-1 font-medium">
            {{ result?.audit_event_status ?? 'SOURCE REQUIRED' }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-siris-muted">
            Commit
          </dt>
          <dd class="mt-1 font-medium">
            {{ result ? (result.commit_enabled ? 'tersedia' : 'dinonaktifkan') : 'belum dijalankan' }}
          </dd>
        </div>
      </dl>

      <div class="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
        <label class="block text-sm font-medium text-siris-ink">
          Jenis impor UJI
          <select
            v-model="selectedKind"
            class="mt-2 block min-h-11 w-full rounded border border-siris-border bg-white p-2 text-sm"
            :disabled="kindOptionsList.length === 0 || running"
          >
            <option
              v-for="option in kindOptionsList"
              :key="option.value"
              :value="option.value"
            >{{ option.label }}</option>
          </select>
          <span
            v-if="kindOptionsList.length === 0"
            class="mt-1 block text-xs font-normal text-siris-muted"
          >
            Sesi tidak memiliki jenis impor yang diizinkan untuk role ini.
          </span>
        </label>
        <label class="block text-sm font-medium text-siris-ink">
          Batch UJI yang tersimpan
          <select
            v-model="selectedBatchId"
            class="mt-2 block min-h-11 w-full rounded border border-siris-border bg-white p-2 text-sm"
            :disabled="runnableBatches.length === 0 || running"
          >
            <option :value="null">
              Pilih batch tersimpan
            </option>
            <option
              v-for="item in runnableBatches"
              :key="item.batch_id"
              :value="item.batch_id"
            >{{ item.batch_id }} — {{ item.source_reference }} ({{ item.row_count }} baris)</option>
          </select>
          <span
            v-if="historyLoading"
            class="mt-1 block text-xs font-normal text-siris-muted"
          >
            Memuat riwayat batch…
          </span>
          <span
            v-else-if="!historyLoaded"
            class="mt-1 block text-xs font-normal text-siris-muted"
          >
            Riwayat batch belum dimuat.
          </span>
          <span
            v-else-if="runnableBatches.length === 0"
            class="mt-1 block text-xs font-normal text-siris-muted"
          >
            Belum ada batch STAGED untuk jenis dan gudang ini. Buat batch melalui layar impor terlebih dahulu.
          </span>
        </label>
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center gap-2 rounded bg-siris-primary px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="!selectedRunnableBatch"
          @click="runValidation"
        >
          <LoaderCircle
            v-if="running"
            class="h-4 w-4 animate-spin"
          />
          <CheckCircle2
            v-else
            class="h-4 w-4"
          />
          {{ running ? 'Memvalidasi…' : 'Jalankan validasi UJI' }}
        </button>
      </div>

      <div
        v-if="errorMessage"
        role="alert"
        class="flex items-start gap-2 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-900"
      >
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" /><span>{{ errorMessage }}</span>
      </div>
      <div
        v-if="successMessage"
        role="status"
        class="flex items-start gap-2 rounded border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
      >
        <CheckCircle2 class="mt-0.5 h-4 w-4 shrink-0" /><span>{{ successMessage }}</span>
      </div>
      <div
        v-if="historyError"
        role="alert"
        class="flex items-start gap-2 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-900"
      >
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" /><span>{{ historyError }}</span>
      </div>
    </section>

    <section
      v-if="result"
      class="space-y-4 rounded-lg border border-siris-border bg-white p-5 sm:p-6"
      aria-live="polite"
    >
      <header class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="text-lg font-semibold text-siris-ink">
            Hasil validasi
          </h2>
          <p class="mt-1 text-sm text-siris-muted">
            Validasi pada batch {{ result.batch_id }} pada {{ new Date(result.preview_expires_at).toLocaleString('id-ID') }}.
          </p>
        </div>
        <span
          class="rounded border px-3 py-1 text-sm font-bold"
          :class="result.status === 'VALID' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-red-300 bg-red-50 text-red-900'"
        >{{ result.status }}</span>
      </header>

      <div class="grid gap-3 sm:grid-cols-4">
        <div class="rounded bg-slate-50 p-3 text-sm">
          <div class="text-xs text-siris-muted">
            Baris
          </div>
          <strong>{{ result.row_count }}</strong>
        </div>
        <div class="rounded bg-slate-50 p-3 text-sm">
          <div class="text-xs text-siris-muted">
            Error
          </div>
          <strong>{{ result.error_count }}</strong>
        </div>
        <div class="rounded bg-slate-50 p-3 text-sm">
          <div class="text-xs text-siris-muted">
            Warning
          </div>
          <strong>{{ result.warning_count }}</strong>
        </div>
        <div class="rounded bg-slate-50 p-3 text-sm">
          <div class="text-xs text-siris-muted">
            Kedaluwarsa
          </div>
          <strong>{{ new Date(result.preview_expires_at).toLocaleString('id-ID') }}</strong>
        </div>
      </div>

      <div class="grid gap-2 sm:grid-cols-2">
        <p class="flex items-start gap-2 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
          <TriangleAlert class="h-4 w-4 shrink-0" />Referensi snapshot: {{ result.reference_revision_status }}. Tidak ada revisi referensi bisnis pada tahap ini.
        </p>
        <p class="flex items-start gap-2 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
          <CircleHelp class="h-4 w-4 shrink-0" />Audit event: {{ result.audit_event_status }} pada batch {{ result.batch_id }}. Commit: {{ result.commit_enabled ? 'tersedia' : 'dinonaktifkan' }}.
        </p>
      </div>

      <div
        v-if="displayedIssues.length"
        class="overflow-x-auto rounded border border-siris-border"
      >
        <table class="min-w-full text-left text-sm">
          <caption class="sr-only">
            Daftar error dan warning validasi
          </caption>
          <thead class="bg-slate-50 text-xs uppercase text-siris-muted">
            <tr>
              <th class="px-3 py-2">
                Tingkat
              </th>
              <th class="px-3 py-2">
                Baris
              </th>
              <th class="px-3 py-2">
                Kode
              </th>
              <th class="px-3 py-2">
                Pesan
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="issue in displayedIssues"
              :key="issue.id"
              class="border-t border-siris-border"
            >
              <td class="px-3 py-2 font-semibold">
                {{ issue.severity }}
              </td>
              <td class="px-3 py-2">
                {{ (issue.rowNumbers ?? issue.row_numbers ?? []).join(', ') || '—' }}
              </td>
              <td class="px-3 py-2 font-mono text-xs">
                {{ issue.code }}
              </td>
              <td class="px-3 py-2">
                {{ issue.message }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p
        v-else
        class="rounded border border-siris-border bg-slate-50 p-4 text-sm text-siris-muted"
      >
        Tidak ada diagnostic pada preview ini.
      </p>

      <div
        v-if="normalizedRows.length"
        class="overflow-x-auto rounded border border-siris-border"
      >
        <table class="min-w-full text-left text-sm">
          <caption class="sr-only">
            Baris data ternormalisasi
          </caption>
          <thead class="bg-slate-50 text-xs uppercase text-siris-muted">
            <tr>
              <th class="px-3 py-2">
                Baris
              </th>
              <th
                v-for="key in normalizedColumns"
                :key="key"
                class="px-3 py-2"
              >
                {{ key }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in normalizedRows"
              :key="row.row_number"
              class="border-t border-siris-border"
            >
              <td class="px-3 py-2">
                {{ row.row_number }}
              </td>
              <td
                v-for="key in normalizedColumns"
                :key="key"
                class="px-3 py-2"
              >
                {{ formatValue(row.normalized[key]) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p class="text-xs text-siris-muted">
        Validasi ini bukan persetujuan bisnis. Status kontrak masih PROPOSED, referensi revisi masih SOURCE REQUIRED, dan commit tetap dinonaktifkan.
      </p>
    </section>
  </main>
</template>
