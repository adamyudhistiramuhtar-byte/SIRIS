<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { AlertCircle, LoaderCircle, Upload } from 'lucide-vue-next';
import { ApiClientError, apiClient } from '../../shared/api/client';
import { generateIdempotencyKey } from '../../shared/api/idempotency';
import { canPerformAction } from '../../shared/access/access-matrix';
import { sessionStore } from '../../shared/session/session-context';

interface StockLine { id: string; material_code: string; uom: string; system_quantity: string }
interface Snapshot { id: string; cutoff_id: string; created_at: string; lines: StockLine[] }
interface EvidenceMeta {
  evidence_id: string; stock_line_id: string; file_name: string;
  size_bytes: number; media_type: string;
}

const warehouseId = computed(() => sessionStore.state.activeWarehouseId);
const canUpload = computed(() => canPerformAction(sessionStore.state.role, 'UC-11', 'upload_evidence', sessionStore.state.mode));
const canDownload = computed(() => canPerformAction(sessionStore.state.role, 'UC-11', 'download_evidence', sessionStore.state.mode));
const snapshots = ref<Snapshot[]>([]);
const selectedLineId = ref('');
const loading = ref(false);
const uploading = ref(false);
const uploadKey = ref<{ scope: string; key: string } | null>(null);
const error = ref('');
const message = ref('');
const evidence = ref<EvidenceMeta | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

const lines = computed(() => snapshots.value.flatMap((snapshot) => snapshot.lines.map((line) => ({
  ...line, snapshotId: snapshot.id,
}))));

function messageFor(errorValue: unknown): string {
  if (errorValue instanceof ApiClientError) {
    if (errorValue.statusCode === 403) return 'Akses evidence ditolak untuk role atau gudang sesi ini.';
    if (errorValue.statusCode === 401) return 'Sesi berakhir. Masuk kembali untuk mengunggah evidence.';
    if (errorValue.statusCode === 413) return 'File melebihi batas 5 MB.';
    if (errorValue.code === 'INVALID_FILE') return 'File harus PDF, JPEG, atau PNG yang valid.';
    return `${errorValue.message} (kode ${errorValue.code})`;
  }
  return 'Evidence UJI tidak dapat diproses. Periksa koneksi API dan coba kembali.';
}

async function loadTargets() {
  if (!warehouseId.value || loading.value) return;
  loading.value = true;
  error.value = '';
  try {
    const response = await apiClient.get<{ items: Snapshot[] }>('/inventory/snapshots', {
      params: { warehouse_id: warehouseId.value, mode: 'UJI' }, responseFormat: 'envelope',
    });
    snapshots.value = response.data.items;
    selectedLineId.value = lines.value[0]?.id ?? '';
  } catch (cause) {
    snapshots.value = [];
    error.value = messageFor(cause);
  } finally {
    loading.value = false;
  }
}

async function upload() {
  if (!canUpload.value || uploading.value) return;
  const file = fileInput.value?.files?.[0];
  if (!selectedLineId.value || !file) {
    error.value = 'Pilih baris stok dan file evidence terlebih dahulu.';
    return;
  }
  uploading.value = true;
  error.value = '';
  message.value = '';
  try {
    const form = new FormData();
    form.append('stock_line_id', selectedLineId.value);
    form.append('file', file);
    // Satu kunci per unggahan logis: retry setelah gagal memakai kunci yang sama agar server melakukan replay.
    const scope = `${selectedLineId.value}:${file.name}:${file.size}:${file.lastModified}`;
    if (uploadKey.value?.scope !== scope) {
      const generated = generateIdempotencyKey();
      uploadKey.value = generated ? { scope, key: generated } : null;
    }
    if (!uploadKey.value) {
      error.value = 'Idempotency key tidak dapat dibuat dengan secure random; unggah dibatalkan.';
      uploading.value = false;
      return;
    }
    const response = await apiClient.post<EvidenceMeta>('/evidence', form, {
      headers: { 'Idempotency-Key': uploadKey.value.key },
      responseFormat: 'envelope',
    });
    uploadKey.value = null;
    evidence.value = response.data;
    message.value = `Evidence ${response.data.evidence_id} tersimpan.`;
    if (fileInput.value) fileInput.value.value = '';
  } catch (cause) {
    evidence.value = null;
    error.value = messageFor(cause);
  } finally {
    uploading.value = false;
  }
}

async function download(url: string) {
  if (!canDownload.value) return;
  try {
    const blob = await apiClient.getBlob(url);
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = evidence.value?.file_name ?? 'evidence';
    anchor.click();
    // Dilepas setelah unduhan sempat dimulai; pelepasan sinkron dapat membatalkannya pada sebagian peramban.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
  } catch (cause) {
    error.value = messageFor(cause);
  }
}

watch(warehouseId, () => { evidence.value = null; void loadTargets(); });
onMounted(() => { void loadTargets(); });
</script>

<template>
  <div
    class="mx-auto w-full max-w-5xl space-y-6"
    :aria-busy="loading || uploading"
  >
    <section class="space-y-5 rounded-lg border border-siris-border bg-siris-card p-5 sm:p-6">
      <header>
        <div class="flex items-center gap-2">
          <span class="rounded bg-siris-info-bg px-2 py-0.5 text-xs font-bold text-siris-info">UC-11</span>
          <span class="rounded border border-siris-warning bg-siris-warning-bg px-2 py-0.5 text-xs font-semibold text-siris-warning">PROPOSED</span>
        </div>
        <h2 class="mt-3 text-xl font-semibold text-siris-ink">
          Arsip Bukti Kartu Stok
        </h2>
        <p class="mt-1 text-sm text-siris-muted">
          Menyimpan evidence privat pada satu baris stok UJI. File dibatasi 5 MB, hanya PDF/JPEG/PNG
          valid, disimpan di luar web root, dan diunduh melalui sesi terotorisasi.
        </p>
      </header>

      <div
        v-if="error"
        role="alert"
        class="flex items-start gap-2 rounded border border-siris-danger bg-siris-danger-bg p-3 text-sm text-siris-danger"
      >
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />{{ error }}
      </div>

      <div
        v-if="!canUpload"
        role="status"
        class="rounded border border-dashed border-siris-border bg-siris-canvas p-4 text-sm text-siris-muted"
      >
        Role ini tidak berhak mengunggah evidence.
      </div>
      <template v-else>
        <div
          v-if="lines.length === 0"
          class="rounded border border-dashed border-siris-border bg-siris-canvas p-4 text-sm text-siris-muted"
        >
          Belum ada baris stok tersimpan. Impor dan commit STOCK terlebih dahulu.
        </div>
        <label
          v-else
          class="block text-sm"
        >
          <span class="font-medium text-siris-ink">Baris stok target</span>
          <select
            v-model="selectedLineId"
            class="mt-1 w-full rounded border border-siris-border bg-siris-canvas px-3 py-2"
          >
            <option
              v-for="line in lines"
              :key="line.id"
              :value="line.id"
            >
              {{ line.material_code }} · {{ line.uom }} · {{ line.system_quantity }}
            </option>
          </select>
        </label>
        <label class="block text-sm">
          <span class="font-medium text-siris-ink">File evidence (PDF/JPEG/PNG, maks. 5 MB)</span>
          <input
            ref="fileInput"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            class="mt-1 block w-full text-sm"
          >
        </label>
        <button
          type="button"
          class="inline-flex min-h-11 items-center gap-2 rounded bg-siris-primary px-4 py-2 text-sm font-semibold text-[var(--button-primary-fg)] disabled:opacity-50"
          :disabled="uploading"
          @click="upload"
        >
          <LoaderCircle
            v-if="uploading"
            class="h-4 w-4 animate-spin"
          />
          <Upload
            v-else
            class="h-4 w-4"
          />
          {{ uploading ? 'Mengunggah…' : 'Unggah evidence' }}
        </button>
      </template>

      <p
        v-if="message"
        role="status"
        class="rounded border border-siris-border bg-siris-canvas p-3 text-sm text-siris-ink"
      >
        {{ message }}
      </p>

      <div
        v-if="evidence"
        class="space-y-2 rounded border border-siris-border p-3 text-sm"
      >
        <h3 class="font-semibold text-siris-ink">
          Metadata evidence
        </h3>
        <p>ID: <span class="font-mono text-xs">{{ evidence.evidence_id }}</span></p>
        <p>Baris stok: <span class="font-mono text-xs">{{ evidence.stock_line_id }}</span></p>
        <p>Nama file: {{ evidence.file_name }}</p>
        <p>Ukuran: {{ evidence.size_bytes }} byte · Tipe: {{ evidence.media_type }}</p>
        <button
          type="button"
          class="rounded border border-siris-border px-3 py-1 text-xs font-semibold disabled:opacity-50"
          :disabled="!canDownload"
          @click="download(`/evidence/${evidence.evidence_id}/content`)"
        >
          Unduh evidence
        </button>
      </div>
    </section>
  </div>
</template>
