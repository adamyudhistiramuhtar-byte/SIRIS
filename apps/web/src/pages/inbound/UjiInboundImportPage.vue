<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { AlertCircle, CheckCircle2, CircleHelp, LoaderCircle, Upload, TriangleAlert, XCircle } from 'lucide-vue-next';
import { ApiClientError, apiClient } from '../../shared/api/client';
import { sessionStore } from '../../shared/session/session-context';
import StockBalancePreview from '../../components/patterns/StockBalancePreview.vue';
import type { StockPreviewCutoff, StockPreviewRow } from '../../shared/import/stock-preview-types';

type ImportKind = 'EXPECTED' | 'COMMITMENT' | 'RECEIVING' | 'STOCK' | 'COUNT';
const props = withDefaults(defineProps<{ kind?: ImportKind }>(), { kind: 'EXPECTED' });

type FixtureMetadata = {
  kind?: string;
  mode?: string;
  contract_version?: string;
  source_name?: string;
  source_reference?: string;
  source_timezone?: string;
  cutoff_id?: string;
};
type StagedBatch = {
  batch_id: string;
  kind: ImportKind;
  warehouse_id: string;
  mode: 'UJI';
  status: 'STAGED' | 'PREVIEW_READY' | 'CANCELLED';
  source_hash: string;
  row_count: number;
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
  kind: ImportKind;
  warehouse_id: string;
  mode: 'UJI';
  cutoff_id?: string | null;
  status: 'VALID' | 'INVALID';
  status_contract_status: 'PROPOSED';
  error_count: number;
  warning_count: number;
  row_count: number;
  issues: PreviewIssue[];
  normalized_rows: Array<{ row_number: number; normalized: Record<string, unknown> }>;
  preview_expires_at: string;
  reference_revision_status: 'SOURCE REQUIRED';
  audit_event_status: 'RECORDED' | 'SOURCE REQUIRED';
  commit_enabled: false;
};
type ImportHistoryItem = {
  batch_id: string;
  kind: ImportKind;
  warehouse_id: string;
  mode: 'UJI';
  status: 'STAGED' | 'PREVIEW_READY' | 'COMMITTED' | 'CANCELLED';
  preview_state: 'VALID' | 'INVALID' | null;
  row_count: number;
  source_reference: string;
  created_at: string;
};

function generateIdempotencyKey(): string {
  const cryptoRef = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (!cryptoRef) return '';
  const randomUUID = cryptoRef.randomUUID;
  if (randomUUID) return randomUUID.call(cryptoRef) || '';
  const getRandomValues = cryptoRef.getRandomValues;
  const bytes = new Uint8Array(16);
  if (getRandomValues) {
    getRandomValues.call(cryptoRef, bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  return '';
}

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
const inputId = computed(() => `fixture-${props.kind.toLowerCase()}`);
const file = ref<File | null>(null);
const fixtureMetadata = ref<FixtureMetadata | null>(null);
const batch = ref<StagedBatch | null>(null);
const idempotencyKey = ref<string>('');
const preview = ref<PersistedPreview | null>(null);
const isLoading = ref(false);
const busyAction = ref<'stage' | 'validate' | 'read' | 'cancel' | null>(null);
const errorMessage = ref('');
const unknownPreparation = ref(false);
const successMessage = ref('');
const historyItems = ref<ImportHistoryItem[]>([]);
const historyLoading = ref(false);
const historyError = ref('');
const historyLoaded = ref(false);

const warehouse = computed(() => session.value.warehouses.find((item) => item.id === session.value.activeWarehouseId) ?? null);
const canStage = computed(() => Boolean(file.value && fixtureMetadata.value && warehouse.value && !batch.value && !isLoading.value && !unknownPreparation.value));
const canManageBatch = computed(() => batch.value?.status === 'STAGED' || batch.value?.status === 'PREVIEW_READY');
const displayedIssues = computed(() => preview.value?.issues ?? []);
const stockPreviewRows = computed<StockPreviewRow[]>(() => {
  if (props.kind !== 'STOCK' || !preview.value) return [];
  return preview.value.normalized_rows.map((row) => ({
    rowNumber: row.row_number,
    materialCode: String(row.normalized.material_code ?? ''),
    uom: String(row.normalized.uom ?? ''),
    systemQuantity:
      row.normalized.system_quantity === null || row.normalized.system_quantity === undefined
        ? null
        : String(row.normalized.system_quantity),
  }));
});
const stockPreviewCutoff = computed<StockPreviewCutoff | null>(() => {
  const cutoffId = preview.value?.cutoff_id;
  return cutoffId ? { cutoffId } : null;
});
const normalizedColumns = computed(() => {
  const columns = new Set<string>();
  for (const row of preview.value?.normalized_rows ?? []) {
    for (const key of Object.keys(row.normalized)) columns.add(key);
  }
  return [...columns];
});

function resetResult() {
  batch.value = null;
  preview.value = null;
  errorMessage.value = '';
  successMessage.value = '';
  unknownPreparation.value = false;
}

async function selectFile(event: Event) {
  const selected = (event.target as HTMLInputElement).files?.[0] ?? null;
  file.value = selected;
  fixtureMetadata.value = null;
  resetResult();
  idempotencyKey.value = '';
  if (!selected) return;
  try {
    const parsed: unknown = JSON.parse(await selected.text());
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Bentuk fixture tidak valid.');
    const metadata = (parsed as { metadata?: unknown }).metadata;
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw new Error('Metadata fixture tidak tersedia.');
    const candidate = metadata as FixtureMetadata;
    if (candidate.kind !== props.kind || candidate.mode !== 'UJI' || candidate.contract_version !== 'proposed-0.1' || !candidate.source_name || !candidate.source_reference) {
      throw new Error(`Pilih fixture ${props.kind} UJI proposed-0.1 yang didukung.`);
    }
    if (['STOCK', 'COUNT'].includes(props.kind) && !candidate.cutoff_id) {
      throw new Error('Fixture STOCK/COUNT harus mencantumkan cutoff UJI sesuai kontrak.');
    }
    fixtureMetadata.value = candidate;
  } catch (error) {
    file.value = null;
    errorMessage.value = error instanceof Error ? error.message : 'Fixture JSON tidak dapat dibaca.';
  }
}

function requestError(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.outcome === 'unknown') return 'Hasil unggah belum dapat dipastikan. Jangan unggah ulang otomatis; batch STAGED mungkin sudah tersimpan. Catat waktu dan hubungi pengelola UJI untuk pemeriksaan.';
    if (error.statusCode === 401) return 'Sesi berakhir. Masuk kembali sebelum melanjutkan.';
    if (error.statusCode === 403) return 'Akses ditolak untuk peran atau gudang pada sesi ini.';
    if (error.statusCode === 404) return 'Batch tidak ditemukan atau bukan milik sesi ini.';
    if (error.statusCode === 409 && error.code === 'BATCH_STATE_INVALID') return 'Batch tidak dapat dibatalkan pada state saat ini.';
    if (error.statusCode === 409 || error.statusCode === 410) return 'Preview berubah atau kedaluwarsa. Jalankan validasi ulang jika batch masih tersedia.';
    return `${error.message} (kode ${error.code})`;
  }
  return 'Permintaan gagal. Periksa koneksi ke backend UJI.';
}

async function stageFixture() {
  if (!canStage.value || !file.value || !fixtureMetadata.value || !warehouse.value) return;
  isLoading.value = true;
  busyAction.value = 'stage';
  errorMessage.value = '';
  successMessage.value = '';
  batch.value = null;
  preview.value = null;
  const metadata = {
    kind: props.kind,
    warehouse_id: warehouse.value.id,
    mode: 'UJI',
    contract_version: 'proposed-0.1',
    source_name: fixtureMetadata.value.source_name,
    source_reference: fixtureMetadata.value.source_reference,
    ...(fixtureMetadata.value.source_timezone ? { source_timezone: fixtureMetadata.value.source_timezone } : {}),
    ...(fixtureMetadata.value.cutoff_id ? { cutoff_id: fixtureMetadata.value.cutoff_id } : {}),
  };
  const body = new FormData();
  body.set('metadata', JSON.stringify(metadata));
  body.set('file', file.value, file.value.name);
  try {
    if (!idempotencyKey.value) idempotencyKey.value = generateIdempotencyKey();
    if (!idempotencyKey.value) {
      unknownPreparation.value = true;
      errorMessage.value = 'Idempotency key tidak dapat dibuat dengan secure random; unggahan dibatalkan.';
      return;
    }
    const response = await apiClient.post<StagedBatch>('/imports', body, {
      responseFormat: 'envelope',
      headers: { 'Idempotency-Key': idempotencyKey.value },
    });
    batch.value = response.data;
    successMessage.value = `Batch UJI ${batch.value.batch_id} tersimpan di staging (${batch.value.row_count} baris).`;
    void loadHistory();
  } catch (error) {
    errorMessage.value = error instanceof ApiClientError && error.statusCode === 409 && error.code === 'IDEMPOTENCY_CONFLICT'
      ? 'Idempotency conflict: key ini sudah dipakai untuk payload berbeda pada upaya upload yang sama.'
      : requestError(error);
    unknownPreparation.value = error instanceof ApiClientError && error.outcome === 'unknown';
  } finally {
    isLoading.value = false;
    busyAction.value = null;
  }
}

async function validateAndReadPreview() {
  if (!batch.value || !canManageBatch.value || isLoading.value) return;
  isLoading.value = true;
  busyAction.value = 'validate';
  errorMessage.value = '';
  successMessage.value = '';
  try {
    await apiClient.post<PersistedPreview>(`/imports/${encodeURIComponent(batch.value.batch_id)}/validation`, undefined, { responseFormat: 'envelope' });
    busyAction.value = 'read';
    const response = await apiClient.get<PersistedPreview>(`/imports/${encodeURIComponent(batch.value.batch_id)}/preview`, { responseFormat: 'envelope' });
    preview.value = response.data;
    successMessage.value = 'Hasil preview dibaca kembali dari penyimpanan PostgreSQL UJI.';
  } catch (error) {
    errorMessage.value = requestError(error);
  } finally {
    isLoading.value = false;
    busyAction.value = null;
  }
}

/** Lanjutkan batch tersimpan dari riwayat agar pengguna tidak kehilangan konteks setelah muat ulang. */
async function openStagedBatch(item: ImportHistoryItem) {
  if (isLoading.value || !['STAGED', 'PREVIEW_READY'].includes(item.status)) return;
  resetResult();
  batch.value = {
    batch_id: item.batch_id,
    kind: item.kind,
    warehouse_id: item.warehouse_id,
    mode: item.mode,
    status: item.status as StagedBatch['status'],
    source_hash: '',
    row_count: item.row_count,
  };
  successMessage.value = `Melanjutkan batch ${item.batch_id} (${item.row_count} baris).`;
  if (!item.preview_state) return;
  isLoading.value = true;
  busyAction.value = 'read';
  try {
    const response = await apiClient.get<PersistedPreview>(
      `/imports/${encodeURIComponent(item.batch_id)}/preview`,
      { responseFormat: 'envelope' },
    );
    preview.value = response.data;
    successMessage.value = `Preview tersimpan batch ${item.batch_id} dibaca kembali.`;
  } catch (error) {
    errorMessage.value = requestError(error);
  } finally {
    isLoading.value = false;
    busyAction.value = null;
  }
}

async function cancelBatch() {
  if (!batch.value || !canManageBatch.value || isLoading.value) return;
  if (!window.confirm(`Batalkan batch UJI ${batch.value.batch_id}? Preview batch ini tidak dapat digunakan lagi.`)) return;
  isLoading.value = true;
  busyAction.value = 'cancel';
  errorMessage.value = '';
  successMessage.value = '';
  try {
    const response = await apiClient.post<{ batch_id: string; state: 'CANCELLED' }>(
      `/imports/${encodeURIComponent(batch.value.batch_id)}/cancellation`,
      { reason: 'Dibatalkan oleh pengguna melalui layar impor UJI.' },
      { responseFormat: 'envelope' },
    );
    batch.value = { ...batch.value, status: response.data.state };
    preview.value = null;
    successMessage.value = 'Batch UJI dibatalkan. Staging tidak dapat divalidasi atau dibaca sebagai preview.';
  } catch (error) {
    errorMessage.value = requestError(error);
  } finally {
    isLoading.value = false;
    busyAction.value = null;
  }
}

async function loadHistory() {
  if (!warehouse.value) {
    historyError.value = 'Sesi tidak memiliki gudang aktif.';
    return;
  }
  historyLoading.value = true;
  historyError.value = '';
  try {
    const response = await apiClient.get<{ items: ImportHistoryItem[] }>('/imports', {
      params: { kind: props.kind, warehouse_id: warehouse.value.id, limit: 20 },
      responseFormat: 'envelope',
    });
    historyItems.value = response.data.items;
    historyLoaded.value = true;
  } catch (error) {
    historyError.value = requestError(error);
    historyLoaded.value = false;
  } finally {
    historyLoading.value = false;
  }
}

function formatValue(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

watch(
  () => [session.value.activeWarehouseId, props.kind] as const,
  () => {
    resetResult();
    historyItems.value = [];
    historyLoaded.value = false;
    void loadHistory();
  },
);
</script>

<template>
  <main
    class="mx-auto w-full max-w-6xl space-y-6"
    :aria-busy="isLoading"
  >
    <section class="rounded-lg border border-siris-border bg-white p-5 sm:p-6 space-y-5">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <span class="rounded bg-siris-info-bg px-2 py-0.5 text-xs font-bold text-siris-info">{{ useCaseId }}</span>
            <span class="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">UJI — fixture normalized</span>
          </div>
          <h2 class="mt-3 text-xl font-semibold text-siris-ink">
            {{ pageTitle }}
          </h2>
          <p class="mt-1 max-w-3xl text-sm text-siris-muted">
            Unggah fixture {{ kindLabel[props.kind] }} sintetis, simpan sebagai staging, lalu jalankan validasi dan baca ulang preview tersimpan. CSV/XLSX mitra belum didukung.
          </p>
        </div>
        <div class="rounded border border-siris-border bg-slate-50 px-3 py-2 text-sm">
          <div><span class="text-siris-muted">Mode:</span> <strong>UJI</strong></div>
          <div><span class="text-siris-muted">Gudang sesi:</span> <strong>{{ warehouse?.code ?? 'Tidak tersedia' }}</strong></div>
        </div>
      </div>

      <div class="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
        <label
          :for="inputId"
          class="block text-sm font-medium text-siris-ink"
        >
          Fixture {{ props.kind }} JSON UJI
          <input
            :id="inputId"
            type="file"
            accept="application/json,.json"
            class="mt-2 block min-h-11 w-full rounded border border-siris-border bg-white p-2 text-sm file:mr-3 file:min-h-8 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:text-sm"
            :disabled="isLoading || unknownPreparation"
            @change="selectFile"
          >
          <span class="mt-1 block text-xs font-normal text-siris-muted">Metadata dibaca untuk mengirim kontrak; backend tetap mengurai dan memvalidasi seluruh file.</span>
        </label>
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center gap-2 rounded bg-siris-primary px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="!canStage"
          @click="stageFixture"
        >
          <LoaderCircle
            v-if="busyAction === 'stage'"
            class="h-4 w-4 animate-spin"
          />
          <Upload
            v-else
            class="h-4 w-4"
          />
          {{ busyAction === 'stage' ? 'Menyimpan staging…' : 'Simpan ke staging UJI' }}
        </button>
      </div>

      <dl
        v-if="fixtureMetadata"
        class="grid gap-3 rounded border border-siris-border bg-slate-50 p-4 text-sm sm:grid-cols-3"
      >
        <div>
          <dt class="text-xs text-siris-muted">
            Sumber fixture
          </dt><dd class="mt-1 font-medium">
            {{ fixtureMetadata.source_name }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-siris-muted">
            Referensi sintetis
          </dt><dd class="mt-1 font-medium">
            {{ fixtureMetadata.source_reference }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-siris-muted">
            Kontrak
          </dt><dd class="mt-1 font-medium">
            {{ fixtureMetadata.contract_version }} — PROPOSED
          </dd>
        </div>
      </dl>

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
        v-if="unknownPreparation"
        role="alert"
        class="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
      >
        Unggah tidak diulang otomatis. Batch STAGED mungkin tertinggal; periksa dengan pengelola sebelum memulai ulang.
      </div>
      <div
        v-if="batch"
        class="flex flex-wrap items-center justify-between gap-3 rounded border border-siris-border p-4"
      >
        <div class="text-sm">
          <strong>Batch {{ batch.status }}</strong><div class="mt-1 text-xs text-siris-muted">
            {{ batch.row_count }} baris<span v-if="batch.source_hash"> · {{ batch.source_hash }}</span>
          </div>
        </div>
        <button
          type="button"
          class="min-h-11 rounded border border-siris-border px-4 py-2 text-sm font-semibold text-siris-ink disabled:opacity-50"
          :disabled="isLoading || !canManageBatch"
          @click="validateAndReadPreview"
        >
          <span v-if="busyAction === 'validate'">Memvalidasi…</span><span v-else-if="busyAction === 'read'">Membaca preview…</span><span v-else>Validasi dan baca preview</span>
        </button>
        <button
          v-if="canManageBatch"
          type="button"
          class="inline-flex min-h-11 items-center gap-2 rounded border border-red-200 px-4 py-2 text-sm font-semibold text-red-800 disabled:opacity-50"
          :disabled="isLoading"
          @click="cancelBatch"
        >
          <LoaderCircle
            v-if="busyAction === 'cancel'"
            class="h-4 w-4 animate-spin"
          />
          <XCircle
            v-else
            class="h-4 w-4"
          />
          {{ busyAction === 'cancel' ? 'Membatalkan…' : 'Batalkan batch UJI' }}
        </button>
      </div>
    </section>

    <section class="space-y-4 rounded-lg border border-siris-border bg-white p-5 sm:p-6">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-lg font-semibold text-siris-ink">
            Riwayat batch impor UJI
          </h2>
          <p class="mt-1 text-sm text-siris-muted">
            Batch yang dibuat oleh akun ini untuk jenis impor dan gudang aktif. Ini bukan riwayat domain inbound atau stok.
          </p>
        </div>
        <button
          type="button"
          class="min-h-11 rounded border border-siris-border px-4 text-sm font-semibold disabled:opacity-50"
          :disabled="historyLoading"
          @click="loadHistory"
        >
          {{ historyLoading ? 'Memuat…' : 'Muat riwayat batch' }}
        </button>
      </header>
      <div
        v-if="historyError"
        role="alert"
        class="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-900"
      >
        {{ historyError }}
      </div>
      <div
        v-else-if="historyLoading && !historyLoaded"
        role="status"
        class="text-sm text-siris-muted"
      >
        Memuat riwayat dari PostgreSQL UJI…
      </div>
      <div
        v-else-if="historyLoaded && historyItems.length === 0"
        role="status"
        class="rounded border border-dashed border-siris-border bg-slate-50 p-4 text-sm text-siris-muted"
      >
        Belum ada batch impor untuk filter ini.
      </div>
      <div
        v-else-if="historyItems.length"
        class="overflow-x-auto rounded border border-siris-border"
      >
        <table class="min-w-full text-left text-sm">
          <caption class="sr-only">
            Riwayat batch impor tersimpan
          </caption>
          <thead class="bg-slate-50 text-xs uppercase text-siris-muted">
            <tr>
              <th class="px-3 py-2">
                Dibuat
              </th><th class="px-3 py-2">
                Referensi UJI
              </th><th class="px-3 py-2">
                Baris
              </th><th class="px-3 py-2">
                Status batch
              </th>              <th class="px-3 py-2">
                Validasi
              </th><th class="px-3 py-2">
                ID batch
              </th><th class="px-3 py-2">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in historyItems"
              :key="item.batch_id"
              class="border-t border-siris-border"
            >
              <td class="whitespace-nowrap px-3 py-3">
                {{ new Date(item.created_at).toLocaleString('id-ID') }}
              </td>
              <td class="px-3 py-3">
                {{ item.source_reference }}
              </td>
              <td class="px-3 py-3">
                {{ item.row_count }}
              </td>
              <td class="px-3 py-3">
                {{ item.status }}
              </td>
              <td class="px-3 py-3">
                {{ item.preview_state ?? 'BELUM DIVALIDASI' }}
              </td>
              <td class="px-3 py-3 font-mono text-xs">
                {{ item.batch_id }}
              </td>
              <td class="px-3 py-3">
                <button
                  type="button"
                  class="min-h-9 rounded border border-siris-border px-3 text-xs font-semibold disabled:opacity-50"
                  :disabled="isLoading || !['STAGED', 'PREVIEW_READY'].includes(item.status)"
                  @click="openStagedBatch(item)"
                >
                  {{ item.preview_state ? 'Buka preview' : 'Lanjutkan' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section
      v-if="preview"
      class="space-y-4 rounded-lg border border-siris-border bg-white p-5 sm:p-6"
      aria-live="polite"
    >
      <header class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="text-lg font-semibold text-siris-ink">
            Preview tersimpan
          </h2><p class="mt-1 text-sm text-siris-muted">
            Status validasi kontrak masih PROPOSED; preview bukan persetujuan untuk commit.
          </p>
        </div>
        <span
          class="rounded border px-3 py-1 text-sm font-bold"
          :class="preview.status === 'VALID' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-red-300 bg-red-50 text-red-900'"
        >{{ preview.status }}</span>
      </header>
      <div class="grid gap-3 sm:grid-cols-4">
        <div class="rounded bg-slate-50 p-3 text-sm">
          <div class="text-xs text-siris-muted">
            Baris
          </div><strong>{{ preview.row_count }}</strong>
        </div>
        <div class="rounded bg-slate-50 p-3 text-sm">
          <div class="text-xs text-siris-muted">
            Error
          </div><strong>{{ preview.error_count }}</strong>
        </div>
        <div class="rounded bg-slate-50 p-3 text-sm">
          <div class="text-xs text-siris-muted">
            Warning
          </div><strong>{{ preview.warning_count }}</strong>
        </div>
        <div class="rounded bg-slate-50 p-3 text-sm">
          <div class="text-xs text-siris-muted">
            Kedaluwarsa
          </div><strong>{{ new Date(preview.preview_expires_at).toLocaleString('id-ID') }}</strong>
        </div>
      </div>
      <div class="grid gap-2 sm:grid-cols-2">
        <p class="flex items-start gap-2 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
          <TriangleAlert class="h-4 w-4 shrink-0" />Revisi referensi: {{ preview.reference_revision_status }}.
        </p>
        <p class="flex items-start gap-2 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
          <CircleHelp class="h-4 w-4 shrink-0" />Audit event: {{ preview.audit_event_status }}. Commit dinonaktifkan oleh kontrak.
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
              </th><th class="px-3 py-2">
                Baris
              </th><th class="px-3 py-2">
                Kode
              </th><th class="px-3 py-2">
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
              </td><td class="px-3 py-2">
                {{ (issue.rowNumbers ?? issue.row_numbers ?? []).join(', ') || '—' }}
              </td><td class="px-3 py-2 font-mono text-xs">
                {{ issue.code }}
              </td><td class="px-3 py-2">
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
      <StockBalancePreview
        v-if="props.kind === 'STOCK'"
        :rows="stockPreviewRows"
        :cutoff="stockPreviewCutoff"
        mode="UJI"
        :row-count="preview.row_count"
        title="Preview saldo stok tersimpan"
      />
      <div
        v-if="preview.normalized_rows.length && props.kind !== 'STOCK'"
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
              </th><th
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
              v-for="row in preview.normalized_rows"
              :key="row.row_number"
              class="border-t border-siris-border"
            >
              <td class="px-3 py-2">
                {{ row.row_number }}
              </td><td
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
        Commit: {{ preview.commit_enabled ? 'tersedia' : 'dinonaktifkan' }}. History bisnis dan audit append-only belum tersedia melalui API ini.
      </p>
    </section>
  </main>
</template>
