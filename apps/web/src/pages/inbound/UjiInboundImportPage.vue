<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { AlertCircle, CheckCircle2, CircleHelp, LoaderCircle, Upload, TriangleAlert, XCircle } from 'lucide-vue-next';
import { ApiClientError, apiClient } from '../../shared/api/client';
import { generateIdempotencyKey } from '../../shared/api/idempotency';
import { sessionStore } from '../../shared/session/session-context';
import StockBalancePreview from '../../components/patterns/StockBalancePreview.vue';
import { canPerformAction } from '../../shared/access/access-matrix';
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
  status: 'STAGED' | 'PREVIEW_READY' | 'INVALID' | 'COMMITTED' | 'CANCELLED';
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
  fingerprint: string;
  commit_enabled: boolean;
};
type RecoveryAssessment = {
  outcome: 'INVALID' | 'EXPIRED' | 'CHANGED' | 'CANCELLED' | 'UNKNOWN' | 'VALID' | 'STAGED' | 'COMMITTED';
  stable_batch_uuid: string;
  idempotency_key: string | null;
  allowed_actions: readonly string[];
  retry_mutation: boolean;
  reason: string;
};
type ImportHistoryItem = {
  batch_id: string;
  kind: ImportKind;
  warehouse_id: string;
  mode: 'UJI';
  status: 'STAGED' | 'PREVIEW_READY' | 'INVALID' | 'COMMITTED' | 'CANCELLED';
  preview_state: 'VALID' | 'INVALID' | null;
  row_count: number;
  source_reference: string;
  created_at: string;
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
const ucForKind: Record<ImportKind, 'UC-01' | 'UC-02' | 'UC-03' | 'UC-09' | 'UC-10'> = {
  EXPECTED: 'UC-01',
  COMMITMENT: 'UC-02',
  RECEIVING: 'UC-03',
  STOCK: 'UC-09',
  COUNT: 'UC-10',
};
const fileInput = ref<HTMLInputElement | null>(null);
const file = ref<File | null>(null);
const fixtureMetadata = ref<FixtureMetadata | null>(null);
const sourceName = ref('');
const sourceReference = ref('');
const cutoffId = ref('');
const tabularFile = ref(false);
const batch = ref<StagedBatch | null>(null);
const idempotencyKey = ref<string>('');
// Satu key per kombinasi batch + fingerprint preview agar retry commit dapat replay, bukan commit baru.
const commitKey = ref<{ scope: string; key: string } | null>(null);
// Setelah hasil commit tidak pasti atau konflik, status batch wajib diperiksa sebelum commit boleh diulang.
const commitNeedsRecheck = ref(false);
const preview = ref<PersistedPreview | null>(null);
const isLoading = ref(false);
const busyAction = ref<'stage' | 'validate' | 'read' | 'cancel' | 'commit' | 'recovery' | null>(null);
const recovery = ref<RecoveryAssessment | null>(null);
const errorMessage = ref('');
const unknownPreparation = ref(false);
const successMessage = ref('');
const historyItems = ref<ImportHistoryItem[]>([]);
const historyLoading = ref(false);
const historyError = ref('');
const historyLoaded = ref(false);
const historyRequestId = ref(0);

const warehouse = computed(() => session.value.warehouses.find((item) => item.id === session.value.activeWarehouseId) ?? null);
const canStage = computed(() =>
  Boolean(
    file.value &&
      fixtureMetadata.value &&
      warehouse.value &&
      !batch.value &&
      !isLoading.value &&
      !unknownPreparation.value &&
      canPerformAction(session.value.role, ucForKind[props.kind], 'import', session.value.mode),
  ),
);
const canManageBatch = computed(() =>
  Boolean(
    (batch.value?.status === 'STAGED' || batch.value?.status === 'PREVIEW_READY' || batch.value?.status === 'INVALID') &&
      canPerformAction(session.value.role, ucForKind[props.kind], 'validate', session.value.mode),
  ),
);
const canCancelBatch = computed(
  () => canManageBatch.value && canPerformAction(session.value.role, ucForKind[props.kind], 'cancel', session.value.mode),
);
const canCommit = computed(() =>
  Boolean(
    batch.value &&
      batch.value.status !== 'COMMITTED' &&
      batch.value.status !== 'CANCELLED' &&
      !commitNeedsRecheck.value &&
      preview.value?.status === 'VALID' &&
      preview.value.commit_enabled &&
      preview.value.fingerprint &&
      !isLoading.value &&
      !unknownPreparation.value &&
      canPerformAction(session.value.role, ucForKind[props.kind], 'commit', session.value.mode),
  ),
);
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

function keyForScope(scope: string, store: Map<string, string>): string {
  const existing = store.get(scope);
  if (existing) return existing;
  const key = generateIdempotencyKey();
  if (key) store.set(scope, key);
  return key;
}

function commitKeyFor(batchId: string, fingerprint: string): string {
  return keyForScope(`${batchId}:${fingerprint}`, commitKeys);
}

function recoveryKeyFor(batchId: string, action: string): string {
  return keyForScope(`${batchId}:${action}`, recoveryKeys);
}

function applyRecoveryStatus(outcome: RecoveryAssessment['outcome']): void {
  if (!batch.value) return;
  if (outcome === 'COMMITTED') batch.value = { ...batch.value, status: 'COMMITTED' };
  else if (outcome === 'CANCELLED') batch.value = { ...batch.value, status: 'CANCELLED' };
  else if (outcome === 'INVALID') batch.value = { ...batch.value, status: 'INVALID' };
}

async function reloadBatchStatus(): Promise<void> {
  if (!batch.value) return;
  const batchId = batch.value.batch_id;
  try {
    const response = await apiClient.get<RecoveryAssessment>(
      `/imports/${encodeURIComponent(batchId)}/recovery`,
      { responseFormat: 'envelope' },
    );
    recovery.value = response.data;
    applyRecoveryStatus(response.data.outcome);
  } catch {
    return;
  }
}

function resetImport() {
  file.value = null;
  fixtureMetadata.value = null;
  idempotencyKey.value = '';
  commitKeys.clear();
  recoveryKeys.clear();
  resetResult();
  if (fileInput.value) fileInput.value.value = '';
}

function resetResult() {
  historyRequestId.value += 1;
  batch.value = null;
  preview.value = null;
  recovery.value = null;
  commitKey.value = null;
  commitNeedsRecheck.value = false;
  errorMessage.value = '';
  successMessage.value = '';
  unknownPreparation.value = false;
}

async function selectFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const selected = input.files?.[0] ?? null;
  // Kosongkan nilai input agar fixture yang sama dapat dipilih kembali tanpa muat ulang halaman.
  input.value = '';
  file.value = selected;
  fixtureMetadata.value = null;
  resetResult();
  idempotencyKey.value = '';
  tabularFile.value = false;
  if (!selected) return;
  if (/\.(csv|xlsx)$/i.test(selected.name)) {
    tabularFile.value = true;
    if (!sourceName.value) sourceName.value = selected.name;
    if (!sourceReference.value) sourceReference.value = selected.name.replace(/\.[^.]+$/, '');
    applyTabularMetadata(false);
    return;
  }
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

// `report` bernilai false saat berkas baru dipilih: pengguna belum sempat mengisi kolom, sehingga
// kekurangan metadata tidak ditampilkan sebagai galat. Tombol staging tetap nonaktif sampai lengkap.
function applyTabularMetadata(report = true): boolean {
  if (!sourceName.value.trim() || !sourceReference.value.trim()) {
    if (report) errorMessage.value = 'Isi nama sumber dan referensi sintetis untuk berkas CSV/XLSX.';
    fixtureMetadata.value = null;
    return false;
  }
  if (['STOCK', 'COUNT'].includes(props.kind) && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cutoffId.value.trim())) {
    if (report) errorMessage.value = 'STOCK/COUNT memerlukan UUID cutoff UJI yang valid.';
    fixtureMetadata.value = null;
    return false;
  }
  errorMessage.value = '';
  fixtureMetadata.value = {
    kind: props.kind,
    mode: 'UJI',
    contract_version: 'proposed-0.1',
    source_name: sourceName.value.trim(),
    source_reference: sourceReference.value.trim(),
    ...(cutoffId.value.trim() ? { cutoff_id: cutoffId.value.trim() } : {}),
  };
  return true;
}

function requestError(error: unknown): string {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return 'Operasi dibatalkan. Periksa status batch sebelum mencoba lagi; jangan mengulang mutasi secara otomatis.';
  }
  if (error instanceof ApiClientError) {
    if (error.outcome === 'unknown') return 'Hasil unggah belum dapat dipastikan. Jangan unggah ulang otomatis; batch STAGED mungkin sudah tersimpan. Catat waktu dan hubungi pengelola UJI untuk pemeriksaan.';
    if (error.statusCode === 401) return 'Sesi berakhir. Masuk kembali sebelum melanjutkan.';
    if (error.statusCode === 403) return 'Akses ditolak untuk peran atau gudang pada sesi ini.';
    if (error.statusCode === 404) return 'Batch tidak ditemukan atau bukan milik sesi ini.';
    if (error.statusCode === 409 && error.code === 'BATCH_STATE_INVALID') return 'Batch tidak berada pada state yang mengizinkan aksi ini; muat ulang status batch sebelum mencoba lagi.';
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

async function checkRecovery(force = false): Promise<void> {
  if (!batch.value || (isLoading.value && !force)) return;
  isLoading.value = true;
  busyAction.value = 'recovery';
  errorMessage.value = '';
  successMessage.value = '';
  try {
    const response = await apiClient.get<RecoveryAssessment>(`/imports/${encodeURIComponent(batch.value.batch_id)}/recovery`, { responseFormat: 'envelope' });
    recovery.value = response.data;
    commitNeedsRecheck.value = false;
    if (response.data.outcome === 'COMMITTED' && batch.value) batch.value = { ...batch.value, status: 'COMMITTED' };
    successMessage.value = `Keadaan batch: ${response.data.outcome}. ${response.data.reason}`;
  } catch (error) {
    recovery.value = null;
    errorMessage.value = requestError(error);
  } finally {
    isLoading.value = false;
    busyAction.value = null;
  }
}

async function recoverBatch(action: 'REVALIDATE' | 'NEW_UPLOAD' | 'VALIDATE' | 'QUERY_STATUS'): Promise<void> {
  if (!batch.value || !recovery.value || !recovery.value.allowed_actions.includes(action) || isLoading.value) return;
  const key = recoveryKeyFor(batch.value.batch_id, action);
  if (!key) {
    errorMessage.value = 'Idempotency key tidak dapat dibuat dengan secure random; pemulihan dibatalkan.';
    return;
  }
  isLoading.value = true;
  busyAction.value = 'recovery';
  errorMessage.value = '';
  successMessage.value = '';
  try {
    await apiClient.post(`/imports/${encodeURIComponent(batch.value.batch_id)}/recovery`, { action }, {
      responseFormat: 'envelope', headers: { 'Idempotency-Key': key },
    });
    const doneMessage = action === 'REVALIDATE'
      ? 'Validasi ulang berhasil. Baca ulang preview untuk melihat hasil terbaru.'
      : 'Aksi pemulihan dicatat; tidak ada mutasi otomatis.';
    await checkRecovery(true);
    // Pemeriksaan status menimpa pesan; gabungkan agar hasil aksi tetap terlihat.
    if (!errorMessage.value) successMessage.value = `${doneMessage} ${successMessage.value}`.trim();
  } catch (error) {
    errorMessage.value = requestError(error);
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
  if (isLoading.value || !['STAGED', 'PREVIEW_READY', 'INVALID'].includes(item.status)) return;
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

async function commitBatch() {
  if (!batch.value || !preview.value || !canCommit.value) return;
  const warnings = preview.value.warning_count;
  if (warnings > 0 && !window.confirm(`Preview memiliki ${warnings} peringatan. Lanjutkan commit batch UJI ${batch.value.batch_id}?`)) return;
  const commitScope = `${batch.value.batch_id}:${preview.value.fingerprint}`;
  if (commitKey.value?.scope !== commitScope) {
    const generated = generateIdempotencyKey();
    commitKey.value = generated ? { scope: commitScope, key: generated } : null;
  }
  const key = commitKey.value?.key ?? '';
  if (!key) {
    errorMessage.value = 'Idempotency key tidak dapat dibuat dengan secure random; commit dibatalkan.';
    return;
  }
  isLoading.value = true;
  busyAction.value = 'commit';
  errorMessage.value = '';
  successMessage.value = '';
  try {
    const response = await apiClient.post<{ batch_id: string; state: 'COMMITTED'; committed_count: number }>(
      `/imports/${encodeURIComponent(batch.value.batch_id)}/commit`,
      {
        preview_fingerprint: preview.value.fingerprint,
        acknowledged_warnings: preview.value.issues
          .filter((issue) => issue.severity === 'WARNING')
          .map((issue) => issue.id),
      },
      { responseFormat: 'envelope', headers: { 'Idempotency-Key': key } },
    );
    batch.value = { ...batch.value, status: 'COMMITTED' };
    commitKey.value = null;
    successMessage.value = `Batch UJI ${response.data.batch_id} tercatat COMMITTED (${response.data.committed_count} baris domain).`;
    void loadHistory();
  } catch (error) {
    const unknownOutcome = error instanceof ApiClientError && error.outcome === 'unknown';
    const conflict = error instanceof ApiClientError && error.statusCode === 409;
    if (conflict && error.code === 'PREVIEW_CHANGED') {
      preview.value = null;
    }
    // Key hanya dipertahankan bila hasil tidak pasti (replay); kegagalan pasti memakai key baru pada percobaan berikutnya.
    if (!unknownOutcome) commitKey.value = null;
    if (unknownOutcome || conflict) commitNeedsRecheck.value = true;
    errorMessage.value = unknownOutcome
      ? 'Hasil commit belum dapat dipastikan. Jangan ulangi commit; periksa status batch lewat "Periksa pemulihan" terlebih dahulu.'
      : conflict
        ? 'Status batch berubah saat commit (konflik). Periksa status batch lewat "Periksa pemulihan" sebelum mencoba lagi.'
        : requestError(error);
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
  const requestId = ++historyRequestId.value;
  try {
    const response = await apiClient.get<{ items: ImportHistoryItem[] }>('/imports', {
      params: { kind: props.kind, warehouse_id: warehouse.value.id, limit: 20 },
      responseFormat: 'envelope',
    });
    if (requestId !== historyRequestId.value) return;
    historyItems.value = Array.isArray(response.data.items) ? response.data.items : [];
    historyLoaded.value = true;
  } catch (error) {
    if (requestId === historyRequestId.value) {
      historyError.value = requestError(error);
      historyLoaded.value = false;
    }
  } finally {
    if (requestId === historyRequestId.value) historyLoading.value = false;
  }
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return 'Tidak tersedia';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

</script>

<template>
  <div
    class="mx-auto w-full max-w-6xl space-y-6"
    :aria-busy="isLoading"
  >
    <section class="rounded-lg border border-siris-border bg-siris-card p-5 sm:p-6 space-y-5">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <span class="rounded bg-siris-info-bg px-2 py-0.5 text-xs font-bold text-siris-info">{{ useCaseId }}</span>
            <span class="rounded border border-siris-warning bg-siris-warning-bg px-2 py-0.5 text-xs font-semibold text-siris-warning">UJI — fixture normalized</span>
          </div>
          <h2 class="mt-3 text-xl font-semibold text-siris-ink">
            {{ pageTitle }}
          </h2>
          <p class="mt-1 max-w-3xl text-sm text-siris-muted">
            Unggah berkas UJI {{ kindLabel[props.kind] }} (JSON, CSV, atau XLSX), simpan sebagai staging, lalu jalankan validasi dan baca ulang preview tersimpan.
          </p>
        </div>
        <div class="rounded border border-siris-border bg-siris-canvas px-3 py-2 text-sm">
          <div><span class="text-siris-muted">Mode:</span> <strong>UJI</strong></div>
          <div><span class="text-siris-muted">Gudang sesi:</span> <strong>{{ warehouse?.code ?? 'Tidak tersedia' }}</strong></div>
        </div>
      </div>

      <div class="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
        <label
          :for="inputId"
          class="block text-sm font-medium text-siris-ink"
        >
          Berkas UJI {{ props.kind }} (JSON / CSV / XLSX)
          <input
            :id="inputId"
            ref="fileInput"
            type="file"
            accept="application/json,.json,text/csv,.csv,.xlsx"
            class="mt-2 block min-h-11 w-full rounded border border-siris-border bg-siris-card p-2 text-sm file:mr-3 file:min-h-8 file:rounded file:border-0 file:bg-siris-canvas file:px-3 file:text-sm"
            :disabled="isLoading || unknownPreparation"
            @change="selectFile"
          >
          <span class="mt-1 block text-xs font-normal text-siris-muted">JSON adalah fixture normalized UJI. CSV/XLSX memakai header CANDIDATE dan metadata di bawah; backend tetap mengurai dan memvalidasi seluruh berkas.</span>
        </label>
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center gap-2 rounded bg-siris-primary px-4 py-2 text-sm font-semibold text-[var(--button-primary-fg)] disabled:cursor-not-allowed disabled:opacity-50"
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

      <div
        v-if="tabularFile"
        class="grid gap-3 rounded border border-siris-border bg-siris-canvas p-4 text-sm sm:grid-cols-3"
      >
        <label class="block">
          <span class="text-xs text-siris-muted">Nama sumber UJI</span>
          <input
            v-model="sourceName"
            type="text"
            class="mt-1 block min-h-10 w-full rounded border border-siris-border bg-siris-card p-2"
            @input="applyTabularMetadata(true)"
          >
        </label>
        <label class="block">
          <span class="text-xs text-siris-muted">Referensi sintetis</span>
          <input
            v-model="sourceReference"
            type="text"
            class="mt-1 block min-h-10 w-full rounded border border-siris-border bg-siris-card p-2"
            @input="applyTabularMetadata(true)"
          >
        </label>
        <label
          v-if="['STOCK', 'COUNT'].includes(props.kind)"
          class="block"
        >
          <span class="text-xs text-siris-muted">UUID cutoff UJI</span>
          <input
            v-model="cutoffId"
            type="text"
            class="mt-1 block min-h-10 w-full rounded border border-siris-border bg-siris-card p-2"
            @input="applyTabularMetadata(true)"
          >
        </label>
      </div>

      <dl
        v-if="fixtureMetadata"
        class="grid gap-3 rounded border border-siris-border bg-siris-canvas p-4 text-sm sm:grid-cols-3"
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
        class="flex items-start gap-2 rounded border border-siris-danger bg-siris-danger-bg p-3 text-sm text-siris-danger"
      >
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" /><span>{{ errorMessage }}</span>
      </div>
      <div
        v-if="successMessage"
        role="status"
        class="flex items-start gap-2 rounded border border-siris-success bg-siris-success-bg p-3 text-sm text-siris-success"
      >
        <CheckCircle2 class="mt-0.5 h-4 w-4 shrink-0" /><span>{{ successMessage }}</span>
      </div>
      <div
        v-if="unknownPreparation"
        role="alert"
        class="rounded border border-siris-warning bg-siris-warning-bg p-3 text-sm text-siris-warning"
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
          type="button"
          class="min-h-11 rounded border border-siris-border px-4 py-2 text-sm font-semibold text-siris-ink disabled:opacity-50"
          :disabled="isLoading || !canManageBatch"
          @click="() => checkRecovery()"
        >
          {{ busyAction === 'recovery' ? 'Memeriksa…' : 'Periksa pemulihan' }}
        </button>
        <button
          v-if="recovery && recovery.allowed_actions.includes('REVALIDATE')"
          type="button"
          class="min-h-11 rounded border border-siris-primary px-4 py-2 text-sm font-semibold text-siris-primary disabled:opacity-50"
          :disabled="isLoading"
          @click="recoverBatch('REVALIDATE')"
        >
          Pulihkan dengan validasi ulang
        </button>
        <p
          v-if="recovery && recovery.outcome === 'UNKNOWN'"
          role="alert"
          class="w-full text-sm text-siris-warning"
        >
          Hasil mutasi sebelumnya belum dipastikan. Sistem tidak mengulang otomatis; periksa status batch terlebih dahulu.
        </p>
        <button
          v-if="canCancelBatch"
          type="button"
          class="inline-flex min-h-11 items-center gap-2 rounded border border-siris-danger px-4 py-2 text-sm font-semibold text-siris-danger disabled:opacity-50"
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
        <button
          type="button"
          class="min-h-11 rounded border border-siris-border px-4 py-2 text-sm font-semibold text-siris-ink disabled:opacity-50"
          :disabled="isLoading"
          @click="resetImport"
        >
          Impor batch baru
        </button>
      </div>
    </section>

    <section class="space-y-4 rounded-lg border border-siris-border bg-siris-card p-5 sm:p-6">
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
        class="rounded border border-siris-danger bg-siris-danger-bg p-3 text-sm text-siris-danger"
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
        class="rounded border border-dashed border-siris-border bg-siris-canvas p-4 text-sm text-siris-muted"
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
          <thead class="bg-siris-canvas text-xs uppercase text-siris-muted">
            <tr>
              <th
                scope="col"
                class="px-3 py-2"
              >
                Dibuat
              </th><th
                scope="col"
                class="px-3 py-2"
              >
                Referensi UJI
              </th><th
                scope="col"
                class="px-3 py-2"
              >
                Baris
              </th><th
                scope="col"
                class="px-3 py-2"
              >
                Status batch
              </th>              <th
                scope="col"
                class="px-3 py-2"
              >
                Validasi
              </th><th
                scope="col"
                class="px-3 py-2"
              >
                ID batch
              </th><th
                scope="col"
                class="px-3 py-2"
              >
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
                  :disabled="isLoading || !['STAGED', 'PREVIEW_READY', 'INVALID'].includes(item.status)"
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
      class="space-y-4 rounded-lg border border-siris-border bg-siris-card p-5 sm:p-6"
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
          :class="preview.status === 'VALID' ? 'border-siris-success bg-siris-success-bg text-siris-success' : 'border-siris-danger bg-siris-danger-bg text-siris-danger'"
        >{{ preview.status }}</span>
      </header>
      <div class="grid gap-3 sm:grid-cols-4">
        <div class="rounded bg-siris-canvas p-3 text-sm">
          <div class="text-xs text-siris-muted">
            Baris
          </div><strong>{{ preview.row_count }}</strong>
        </div>
        <div class="rounded bg-siris-canvas p-3 text-sm">
          <div class="text-xs text-siris-muted">
            Error
          </div><strong>{{ preview.error_count }}</strong>
        </div>
        <div class="rounded bg-siris-canvas p-3 text-sm">
          <div class="text-xs text-siris-muted">
            Warning
          </div><strong>{{ preview.warning_count }}</strong>
        </div>
        <div class="rounded bg-siris-canvas p-3 text-sm">
          <div class="text-xs text-siris-muted">
            Kedaluwarsa
          </div><strong>{{ new Date(preview.preview_expires_at).toLocaleString('id-ID') }}</strong>
        </div>
      </div>
      <div class="grid gap-2 sm:grid-cols-2">
        <p class="flex items-start gap-2 rounded border border-siris-warning bg-siris-warning-bg p-3 text-xs text-siris-warning">
          <TriangleAlert class="h-4 w-4 shrink-0" />Revisi referensi: {{ preview.reference_revision_status }}.
        </p>
        <p class="flex items-start gap-2 rounded border border-siris-warning bg-siris-warning-bg p-3 text-xs text-siris-warning">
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
          <thead class="bg-siris-canvas text-xs uppercase text-siris-muted">
            <tr>
              <th
                scope="col"
                class="px-3 py-2"
              >
                Tingkat
              </th><th
                scope="col"
                class="px-3 py-2"
              >
                Baris
              </th><th
                scope="col"
                class="px-3 py-2"
              >
                Kode
              </th><th
                scope="col"
                class="px-3 py-2"
              >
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
        class="rounded border border-siris-border bg-siris-canvas p-4 text-sm text-siris-muted"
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
          <thead class="bg-siris-canvas text-xs uppercase text-siris-muted">
            <tr>
              <th
                scope="col"
                class="px-3 py-2"
              >
                Baris
              </th><th
                v-for="key in normalizedColumns"
                :key="key"
                scope="col"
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
      <div class="flex flex-wrap items-center gap-3">
        <button
          v-if="canCommit"
          type="button"
          class="inline-flex min-h-11 items-center gap-2 rounded bg-siris-ink px-4 text-sm font-semibold text-white disabled:opacity-50"
          :disabled="isLoading"
          @click="commitBatch"
        >
          <LoaderCircle
            v-if="busyAction === 'commit'"
            class="h-4 w-4 animate-spin"
          />
          <CheckCircle2
            v-else
            class="h-4 w-4"
          />
          Commit batch UJI
        </button>
        <p class="text-xs text-siris-muted">
          Commit: {{ batch?.status === 'COMMITTED' ? 'selesai (COMMITTED)' : preview.commit_enabled ? 'tersedia' : 'dinonaktifkan' }}. Commit menulis domain UJI,
          mengubah status batch menjadi COMMITTED, dan mencatat audit append-only.
        </p>
      </div>
    </section>
  </div>
</template>
