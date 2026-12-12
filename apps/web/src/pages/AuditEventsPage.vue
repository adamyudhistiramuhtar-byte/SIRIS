<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { AlertCircle, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-vue-next';
import { ApiClientError, apiClient } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';

type AuditAction = 'import.stage' | 'import.validate' | 'import.commit' | 'import.cancel'
  | 'IMPORT_STAGED' | 'IMPORT_VALIDATED' | 'IMPORT_COMMITTED' | 'IMPORT_CANCELLED';
interface AuditEvent {
  id: string;
  actor_id: string | null;
  warehouse_id: string | null;
  batch_id: string | null;
  mode: 'UJI' | null;
  action: AuditAction;
  outcome: string;
  correlation_id: string;
  context_safe: Record<string, string | number | boolean | null>;
  created_at: string;
}

const warehouseId = computed(() => sessionStore.state.activeWarehouseId);
const events = ref<AuditEvent[]>([]);
const action = ref<AuditAction | ''>('');
const outcome = ref<'SUCCESS' | 'FAILURE' | 'CANCELLED' | 'DENIED' | ''>('');
const batchId = ref('');
const correlationId = ref('');
const loading = ref(false);
const error = ref('');
const hasMore = ref(false);
const nextOffset = ref<number | null>(null);

function messageFor(errorValue: unknown) {
  if (errorValue instanceof ApiClientError && errorValue.statusCode === 403) return 'Akses audit ditolak untuk role atau gudang sesi ini.';
  if (errorValue instanceof ApiClientError && errorValue.statusCode === 401) return 'Sesi berakhir. Masuk kembali untuk melihat audit UJI.';
  if (errorValue instanceof ApiClientError && errorValue.statusCode === 400) return 'Filter audit tidak valid. Periksa format UUID pada ID batch atau Correlation ID, lalu coba kembali.';
  return 'Audit UJI tidak dapat dimuat. Periksa koneksi API dan coba kembali.';
}

async function loadEvents(append = false) {
  if (!warehouseId.value) {
    events.value = [];
    error.value = 'Sesi tidak memiliki gudang aktif.';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const response = await apiClient.get<{ events: AuditEvent[]; has_more: boolean; next_offset: number | null }>('/audit/events', {
      params: {
        warehouse_id: warehouseId.value,
        action: action.value || undefined,
        outcome: outcome.value || undefined,
        batch_id: batchId.value.trim() || undefined,
        correlation_id: correlationId.value.trim() || undefined,
        limit: 50,
        offset: append ? nextOffset.value ?? 0 : 0,
      },
      responseFormat: 'envelope',
    });
    events.value = append ? [...events.value, ...response.data.events] : response.data.events;
    hasMore.value = response.data.has_more;
    nextOffset.value = response.data.next_offset;
  } catch (cause) {
    if (!append) events.value = [];
    error.value = messageFor(cause);
  } finally {
    loading.value = false;
  }
}

function actorLabel(actorId: string | null): string {
  if (!actorId) return 'Tidak tersedia';
  return `${actorId.slice(0, 8)}…`;
}

function safeContext(event: AuditEvent) {
  return Object.entries(event.context_safe)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(' · ');
}

watch(warehouseId, () => { void loadEvents(); });
onMounted(() => { void loadEvents(); });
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
            <span class="rounded bg-siris-info-bg px-2 py-0.5 text-xs font-bold text-siris-info">UC-15</span>
            <span class="rounded border border-siris-warning bg-siris-warning-bg px-2 py-0.5 text-xs font-semibold text-siris-warning">UJI — audit tersimpan</span>
          </div>
          <h2 class="mt-3 text-xl font-semibold text-siris-ink">
            Audit Proses UJI
          </h2>
          <p class="mt-1 max-w-3xl text-sm text-siris-muted">
            Event staging, validasi, dan pembatalan yang tersimpan. Tampilan ini hanya membaca event untuk gudang aktif dan tidak menampilkan berkas sumber.
          </p>
        </div>
        <ShieldCheck
          class="h-6 w-6 text-siris-primary"
          aria-hidden="true"
        />
      </header>

      <div class="flex flex-wrap items-end gap-3">
        <label class="text-sm font-medium text-siris-ink">
          Jenis event
          <select
            v-model="action"
            class="mt-1 block min-h-11 rounded border border-siris-border bg-siris-card px-3"
          >
            <option value="">Semua event UJI</option>
            <option value="import.stage">Staging impor</option>
            <option value="import.validate">Validasi impor</option>
            <option value="import.commit">Commit impor</option>
            <option value="import.cancel">Pembatalan impor</option>
            <option value="IMPORT_STAGED">Staging impor (legacy)</option>
            <option value="IMPORT_VALIDATED">Validasi impor (legacy)</option>
            <option value="IMPORT_COMMITTED">Commit impor (legacy)</option>
            <option value="IMPORT_CANCELLED">Pembatalan impor (legacy)</option>
          </select>
        </label>
        <label class="text-sm font-medium text-siris-ink">
          Hasil
          <select
            v-model="outcome"
            class="mt-1 block min-h-11 rounded border border-siris-border bg-siris-card px-3"
          >
            <option value="">Semua hasil</option>
            <option value="SUCCESS">Berhasil</option>
            <option value="FAILURE">Gagal</option>
            <option value="CANCELLED">Dibatalkan</option>
            <option value="DENIED">Ditolak</option>
          </select>
        </label>
        <label class="min-w-56 flex-1 text-sm font-medium text-siris-ink">
          ID batch
          <input
            v-model="batchId"
            class="mt-1 block min-h-11 w-full rounded border border-siris-border px-3 font-mono text-xs"
            placeholder="UUID batch (opsional)"
          >
        </label>
        <label class="min-w-56 flex-1 text-sm font-medium text-siris-ink">
          Correlation ID
          <input
            v-model="correlationId"
            class="mt-1 block min-h-11 w-full rounded border border-siris-border px-3 font-mono text-xs"
            placeholder="Filter menggunakan UUID"
          >
        </label>
        <button
          type="button"
          class="inline-flex min-h-11 items-center gap-2 rounded border border-siris-border px-4 text-sm font-semibold disabled:opacity-50"
          :disabled="loading"
          @click="loadEvents()"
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
      </div>

      <p class="text-xs text-siris-muted">
        Filter yang didukung API audit UJI: jenis event, hasil, ID batch, dan Correlation ID.
        Filter periode dan aktor belum tersedia pada kontrak API ini; actor ditampilkan sebagai
        ID ringkas dengan ID lengkap pada atribut title.
      </p>

      <div
        v-if="error"
        role="alert"
        class="flex items-start gap-2 rounded border border-siris-danger bg-siris-danger-bg p-3 text-sm text-siris-danger"
      >
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />{{ error }}
      </div>
      <div
        v-else-if="loading && events.length === 0"
        role="status"
        class="flex items-center gap-2 rounded bg-siris-canvas p-4 text-sm text-siris-muted"
      >
        <LoaderCircle class="h-4 w-4 animate-spin" /> Memuat event audit dari API…
      </div>
      <div
        v-else-if="events.length === 0"
        role="status"
        class="rounded border border-dashed border-siris-border bg-siris-canvas p-6 text-sm text-siris-muted"
      >
        Belum ada event audit UJI untuk filter dan gudang ini.
      </div>
      <div
        v-else
        class="overflow-x-auto rounded border border-siris-border"
      >
        <table class="min-w-full text-left text-sm">
          <caption class="sr-only">
            Event audit UJI pada gudang aktif
          </caption>
          <thead class="bg-siris-canvas text-xs uppercase text-siris-muted">
            <tr>
              <th
                scope="col"
                class="px-3 py-2"
              >
                Waktu
              </th><th
                scope="col"
                class="px-3 py-2"
              >
                Aksi
              </th><th
                scope="col"
                class="px-3 py-2"
              >
                Hasil
              </th><th
                scope="col"
                class="px-3 py-2"
              >
                Actor
              </th><th
                scope="col"
                class="px-3 py-2"
              >
                Batch
              </th><th
                scope="col"
                class="px-3 py-2"
              >
                Konteks aman
              </th><th
                scope="col"
                class="px-3 py-2"
              >
                Correlation ID
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="event in events"
              :key="event.id"
              class="border-t border-siris-border align-top"
            >
              <td class="whitespace-nowrap px-3 py-3">
                {{ new Date(event.created_at).toLocaleString('id-ID') }}
              </td>
              <td class="px-3 py-3 font-medium">
                {{ event.action }}
              </td>
              <td class="px-3 py-3">
                {{ event.outcome }}
              </td>
              <td
                class="px-3 py-3 font-mono text-xs"
                :title="event.actor_id ?? 'Actor tidak tercatat'"
              >
                {{ actorLabel(event.actor_id) }}
              </td>
              <td class="px-3 py-3 font-mono text-xs">
                {{ event.batch_id ?? '—' }}
              </td>
              <td class="max-w-sm px-3 py-3 text-xs text-siris-muted">
                {{ safeContext(event) || '—' }}
              </td>
              <td class="px-3 py-3 font-mono text-xs">
                {{ event.correlation_id }}
              </td>
            </tr>
          </tbody>
        </table>
        <div
          v-if="hasMore"
          class="flex justify-end border-t border-siris-border px-3 py-2"
        >
          <button
            type="button"
            class="min-h-10 rounded border border-siris-border px-3 text-sm font-semibold disabled:opacity-50"
            :disabled="loading || nextOffset === null"
            @click="loadEvents(true)"
          >
            {{ loading ? 'Memuat…' : 'Muat event berikutnya' }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>
