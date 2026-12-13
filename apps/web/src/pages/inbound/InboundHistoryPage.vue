<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import AlertBanner from '../../components/primitives/AlertBanner.vue';
import BaseSelect from '../../components/primitives/BaseSelect.vue';
import FormField from '../../components/primitives/FormField.vue';
import StatusBadge from '../../components/primitives/StatusBadge.vue';
import { ApiClientError, apiClient } from '../../shared/api/client';
import { sessionStore } from '../../shared/session/session-context';
import {
  buildInboundHistory,
  formatDate,
  formatEventAt,
  type CommitmentInput,
  type ExpectedInput,
  type InboundHistory,
} from '../../shared/inbound/inbound-history';

// SCR-07 /inbound/history (UC-07, SRS-67). Menampilkan histori janji supplier (INITIAL dan CHANGE)
// per inbound, berdampingan dengan tanggal kebutuhan yang tidak pernah tertimpa janji.
// Batas:
// - Data dibaca dari API-09 mode UJI untuk gudang aktif, bukan fixture sisi klien.
// - Halaman hanya baca. Tidak menghitung keterlambatan atau mismatch (OD-06 masih OPEN).
// - Urutan event menurut event_at; aturan urutan resmi (CF-06) masih OPEN.
// `history` dapat diinjeksi agar halaman dapat diuji tanpa layanan nyata.
const props = defineProps<{ history?: InboundHistory }>();

interface HistoryItem {
  source_ref: string;
  event_ref: string | null;
  event_type: string;
  promised_date: string | null;
  occurred_at: string;
  material_code: string;
  supplier_code: string;
  reference_uom: string;
  requested_date: string;
  expected_quantity: string;
}

const remoteHistory = ref<InboundHistory | null>(null);
const loading = ref(false);
const error = ref('');
const truncated = ref(false);
const warehouseId = computed(() => sessionStore.state.activeWarehouseId);

function messageFor(cause: unknown): string {
  if (cause instanceof ApiClientError && cause.statusCode === 403) return 'Akses riwayat inbound ditolak untuk role atau gudang sesi ini.';
  if (cause instanceof ApiClientError && cause.statusCode === 401) return 'Sesi berakhir. Masuk kembali untuk melihat riwayat inbound.';
  return 'Riwayat inbound UJI tidak dapat dimuat. Periksa koneksi API dan coba kembali.';
}

async function load() {
  if (props.history) return;
  if (!warehouseId.value) {
    remoteHistory.value = null;
    error.value = 'Sesi tidak memiliki gudang aktif.';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const items: HistoryItem[] = [];
    let cursor: string | null = null;
    do {
      const response: { data: { items: HistoryItem[]; next_cursor: string | null } } = await apiClient.get<{ items: HistoryItem[]; next_cursor: string | null }>('/inbound/history', {
        params: { warehouse_id: warehouseId.value, mode: 'UJI', limit: 100, cursor: cursor ?? undefined },
        responseFormat: 'envelope',
      });
      items.push(...response.data.items);
      cursor = response.data.next_cursor;
    } while (cursor && items.length < 500);
    truncated.value = Boolean(cursor);

    const expectedByRef = new Map<string, ExpectedInput>();
    for (const item of items) {
      if (expectedByRef.has(item.source_ref)) continue;
      expectedByRef.set(item.source_ref, {
        source_ref: item.source_ref,
        material_code: item.material_code,
        supplier_code: item.supplier_code,
        uom: item.reference_uom,
        requested_date: item.requested_date,
        expected_quantity: item.expected_quantity,
      });
    }
    const commitments: CommitmentInput[] = items
      .filter((item) => (item.event_type === 'INITIAL' || item.event_type === 'CHANGE') && item.event_ref && item.promised_date)
      .map((item) => ({
        inbound_source_ref: item.source_ref,
        event_ref: item.event_ref as string,
        event_type: item.event_type as 'INITIAL' | 'CHANGE',
        promised_date: item.promised_date as string,
        event_at: item.occurred_at,
      }));
    remoteHistory.value = buildInboundHistory([...expectedByRef.values()], commitments);
  } catch (cause) {
    remoteHistory.value = null;
    error.value = messageFor(cause);
  } finally {
    loading.value = false;
  }
}

watch(warehouseId, () => { void load(); });
onMounted(() => { void load(); });

const history = computed(() => props.history ?? remoteHistory.value ?? { entries: [], orphanEvents: [] });
const selected = ref('');

watch(
  history,
  (value) => {
    if (!value.entries.some((entry) => entry.sourceRef === selected.value)) {
      selected.value = value.entries[0]?.sourceRef ?? '';
    }
  },
  { immediate: true },
);

const options = computed(() =>
  history.value.entries.map((entry) => ({ value: entry.sourceRef, label: entry.sourceRef })),
);
const entry = computed(() => history.value.entries.find((item) => item.sourceRef === selected.value) ?? null);
</script>

<template>
  <div class="siris-inbound-history">
    <header>
      <p class="siris-inbound-history__uc">
        UC-07
      </p>
      <h2 class="siris-inbound-history__title">
        Riwayat Inbound
      </h2>
      <p class="siris-inbound-history__lead">
        Penelusuran kronologis janji supplier (INITIAL dan CHANGE) untuk inbound terpilih. Tanggal
        kebutuhan tidak pernah tertimpa oleh janji.
      </p>
    </header>

    <AlertBanner
      variant="info"
      title="Data simulasi (UJI), hanya lihat"
    >
      Halaman ini membaca API riwayat inbound mode UJI untuk gudang aktif. Tidak ada aksi
      mengubah data. Keterlambatan dan selisih tidak dihitung karena aturannya belum diputuskan.
      Mode ACTUAL belum diaktifkan.
    </AlertBanner>

    <p
      v-if="loading"
      class="siris-inbound-history__empty"
    >
      Memuat riwayat inbound…
    </p>

    <p
      v-if="error"
      class="siris-inbound-history__empty"
      role="alert"
    >
      {{ error }}
    </p>

    <AlertBanner
      v-if="truncated"
      variant="warning"
      title="Riwayat dipotong"
    >
      Hanya 500 event pertama yang dimuat; masih ada data berikutnya yang tidak ditampilkan.
      Persempit data atau hubungi pengelola UJI bila referensi yang dicari tidak muncul.
    </AlertBanner>

    <AlertBanner
      v-if="history.orphanEvents.length > 0"
      variant="warning"
      title="Event tanpa referensi inbound"
    >
      {{ history.orphanEvents.length }} event janji merujuk inbound yang tidak ada pada data
      EXPECTED (MISSING_REFERENCE) dan tidak ditampilkan pada riwayat:
      {{ history.orphanEvents.map((event) => event.event_ref).join(', ') }}.
    </AlertBanner>

    <p
      v-if="history.entries.length === 0"
      class="siris-inbound-history__empty"
    >
      Belum ada data inbound untuk ditampilkan.
    </p>

    <template v-else>
      <FormField
        label="Inbound"
        hint="Pilih referensi inbound untuk melihat riwayat janjinya."
      >
        <template #default="slotProps">
          <BaseSelect
            v-bind="slotProps"
            v-model="selected"
            :options="options"
          />
        </template>
      </FormField>

      <section
        v-if="entry"
        class="siris-inbound-history__detail"
        aria-label="Ringkasan inbound terpilih"
      >
        <dl class="siris-inbound-history__summary">
          <div>
            <dt>Material</dt>
            <dd>{{ entry.materialCode }}</dd>
          </div>
          <div>
            <dt>Supplier</dt>
            <dd>{{ entry.supplierCode }}</dd>
          </div>
          <div>
            <dt>Kuantitas diharapkan</dt>
            <dd>{{ entry.expectedQuantity }} {{ entry.uom }}</dd>
          </div>
          <div>
            <dt>Tanggal kebutuhan</dt>
            <dd data-testid="requested-date">
              {{ formatDate(entry.requestedDate) }}
            </dd>
          </div>
          <div>
            <dt>Janji saat ini</dt>
            <dd data-testid="current-promise">
              {{ entry.currentPromisedDate ? formatDate(entry.currentPromisedDate) : 'Belum ada janji' }}
            </dd>
          </div>
        </dl>

        <AlertBanner
          v-if="entry.sequenceIssue === 'CHANGE_WITHOUT_INITIAL'"
          variant="warning"
          title="Urutan janji tidak sah"
        >
          Riwayat dimulai dari event CHANGE tanpa INITIAL sebelumnya. Event ditampilkan apa adanya
          dan perlu diperiksa pada sumber.
        </AlertBanner>

        <p
          v-if="entry.events.length === 0"
          class="siris-inbound-history__empty"
        >
          Belum ada janji supplier untuk inbound ini.
        </p>

        <table
          v-else
          class="siris-inbound-history__table"
        >
          <caption>
            Riwayat janji untuk {{ entry.sourceRef }}, urut menurut waktu event
          </caption>
          <thead>
            <tr>
              <th scope="col">
                Referensi event
              </th>
              <th scope="col">
                Jenis
              </th>
              <th scope="col">
                Tanggal janji
              </th>
              <th scope="col">
                Waktu event
              </th>
              <th scope="col">
                Keterangan
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="event in entry.events"
              :key="event.eventRef"
            >
              <td>{{ event.eventRef }}</td>
              <td>{{ event.eventType }}</td>
              <td>{{ formatDate(event.promisedDate) }}</td>
              <td>{{ formatEventAt(event.eventAt) }}</td>
              <td>
                <StatusBadge :variant="event.isCurrent ? 'info' : 'neutral'">
                  {{ event.isCurrent ? 'Janji saat ini' : 'Riwayat' }}
                </StatusBadge>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>

<style scoped>
.siris-inbound-history {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}
.siris-inbound-history__uc {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 700;
}
.siris-inbound-history__title {
  margin: 0.25rem 0 0.5rem;
  font-size: 1.5rem;
  font-weight: 700;
}
.siris-inbound-history__lead,
.siris-inbound-history__empty {
  margin: 0;
}
.siris-inbound-history__detail {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.siris-inbound-history__summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: 0.75rem 1.5rem;
  margin: 0;
}
.siris-inbound-history__summary dt {
  font-size: 0.75rem;
  font-weight: 600;
}
.siris-inbound-history__summary dd {
  margin: 0.125rem 0 0;
}
.siris-inbound-history__table {
  width: 100%;
  border-collapse: collapse;
}
.siris-inbound-history__table caption {
  text-align: start;
  padding-block-end: 0.5rem;
  font-weight: 600;
}
.siris-inbound-history__table th,
.siris-inbound-history__table td {
  padding: 0.5rem 0.75rem;
  text-align: start;
  border-block-end: 1px solid var(--color-border-strong);
}
@media (max-width: 40rem) {
  .siris-inbound-history__table {
    display: block;
    overflow-x: auto;
  }
}
</style>
