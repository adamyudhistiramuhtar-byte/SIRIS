<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { AlertCircle, CheckCircle2, CircleHelp, LoaderCircle, Upload, TriangleAlert } from 'lucide-vue-next';
import { ApiClientError, apiClient } from '../../shared/api/client';
import { sessionStore } from '../../shared/session/session-context';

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
  status: 'STAGED';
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
  status: 'VALID' | 'INVALID';
  status_contract_status: 'PROPOSED';
  error_count: number;
  warning_count: number;
  row_count: number;
  issues: PreviewIssue[];
  normalized_rows: Array<{ row_number: number; normalized: Record<string, unknown> }>;
  preview_expires_at: string;
  reference_revision_status: 'SOURCE REQUIRED';
  audit_event_status: 'SOURCE REQUIRED';
  commit_enabled: false;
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
const inputId = computed(() => `fixture-${props.kind.toLowerCase()}`);
const file = ref<File | null>(null);
const fixtureMetadata = ref<FixtureMetadata | null>(null);
const batch = ref<StagedBatch | null>(null);
const preview = ref<PersistedPreview | null>(null);
const isLoading = ref(false);
const busyAction = ref<'stage' | 'validate' | 'read' | null>(null);
const errorMessage = ref('');
const unknownPreparation = ref(false);
const successMessage = ref('');

const warehouse = computed(() => session.value.warehouses.find((item) => item.id === session.value.activeWarehouseId) ?? null);
const canStage = computed(() => Boolean(file.value && fixtureMetadata.value && warehouse.value && !batch.value && !isLoading.value && !unknownPreparation.value));
const displayedIssues = computed(() => preview.value?.issues ?? []);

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
    const response = await apiClient.post<StagedBatch>('/imports', body, { responseFormat: 'envelope' });
    batch.value = response.data;
    successMessage.value = `Batch UJI ${batch.value.batch_id} tersimpan di staging (${batch.value.row_count} baris).`;
  } catch (error) {
    errorMessage.value = requestError(error);
    unknownPreparation.value = error instanceof ApiClientError && error.outcome === 'unknown';
  } finally {
    isLoading.value = false;
    busyAction.value = null;
  }
}

async function validateAndReadPreview() {
  if (!batch.value || isLoading.value) return;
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

function formatValue(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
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
          <h1 class="mt-3 text-xl font-semibold text-siris-ink">
            {{ pageTitle }}
          </h1>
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
            {{ batch.row_count }} baris · {{ batch.source_hash }}
          </div>
        </div>
        <button
          type="button"
          class="min-h-11 rounded border border-siris-border px-4 py-2 text-sm font-semibold text-siris-ink disabled:opacity-50"
          :disabled="isLoading"
          @click="validateAndReadPreview"
        >
          <span v-if="busyAction === 'validate'">Memvalidasi…</span><span v-else-if="busyAction === 'read'">Membaca preview…</span><span v-else>Validasi dan baca preview</span>
        </button>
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
      <div
        v-if="preview.normalized_rows.length"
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
                v-for="key in Object.keys(preview.normalized_rows[0].normalized)"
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
                v-for="key in Object.keys(row.normalized)"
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
