<script setup lang="ts">
import { computed } from 'vue';
import type { ReconciliationRunDetailDto } from '@siris/contracts';
import AlertBanner from '../../components/primitives/AlertBanner.vue';
import StatusBadge from '../../components/primitives/StatusBadge.vue';
import ModuleStatusPage from '../ModuleStatusPage.vue';
import reconciliationFixture from '../../../../../database/fixtures/uji/reconciliation-screen.proposed-0.1.json';
import {
  RECONCILIATION_STATUSES,
  STATUS_LABELS,
  STATUS_VARIANTS,
  quantityText,
  summarizeStatuses,
  toRows,
  varianceText,
  type ReconciliationItem,
  type ReconciliationRejection,
  type ReconciliationRow,
} from '../../shared/reconciliation/reconciliation-screen';

// SCR-12 /inventory/reconciliation (UC-12, SRS-67). Hanya lihat pada baseline UJI.
// Batas:
// - Sumber bawaan adalah fixture SIMULATED dari PR #59 (Draft) di sisi klien, bukan API. Tidak ada
//   bukti integrasi atau persistence. Halaman tidak membuat run dan tidak mengubah data.
// - Keadaan loading, empty, error, dan pembatasan role ditangani ModuleStatusPage.
// - `loader` dapat diinjeksi agar halaman dapat diuji tanpa layanan nyata.
const props = defineProps<{ loader?: () => Promise<readonly unknown[]> }>();

const defaultDetail = reconciliationFixture.screens.run_detail.body as unknown as ReconciliationRunDetailDto;
const defaultLoader = (): Promise<readonly unknown[]> => Promise.resolve(toRows(defaultDetail));
const effectiveLoader = computed(() => props.loader ?? defaultLoader);

function asItems(rows: readonly unknown[]): ReconciliationItem[] {
  return rows as ReconciliationItem[];
}
function rejectionOf(rows: readonly unknown[]): ReconciliationRejection | null {
  const first = asItems(rows)[0];
  return first?.kind === 'rejected' ? first : null;
}
function linesOf(rows: readonly unknown[]): ReconciliationRow[] {
  return asItems(rows).filter((item): item is ReconciliationRow => item.kind === 'line');
}
</script>

<template>
  <ModuleStatusPage
    :loader="effectiveLoader"
    data-source="SIMULATED"
  >
    <template #ready="{ rows }">
      <AlertBanner
        v-if="rejectionOf(rows)"
        variant="danger"
        :title="`Run ditolak (${rejectionOf(rows)?.code})`"
      >
        {{ rejectionOf(rows)?.message }} Seluruh run ditolak; tidak ada baris parsial yang
        ditampilkan.
      </AlertBanner>

      <div
        v-else
        class="siris-recon"
      >
        <AlertBanner
          variant="info"
          title="Hanya lihat, tidak terikat gudang aktif"
        >
          Fixture ini tidak difilter menurut gudang yang sedang aktif. Respons RunDetail pada DOC-09
          belum memuat konteks run (gudang, mode, cutoff, versi aturan), jadi konteks itu belum
          ditampilkan. Selisih hanya ada untuk status Sesuai dan Selisih; status lain ditampilkan
          "Tidak dihitung", bukan 0. Angka tidak dibulatkan.
        </AlertBanner>

        <ul
          class="siris-recon__summary"
          aria-label="Jumlah material per status"
        >
          <li
            v-for="status in RECONCILIATION_STATUSES"
            :key="status"
          >
            <StatusBadge :variant="STATUS_VARIANTS[status]">
              {{ STATUS_LABELS[status] }}
            </StatusBadge>
            <span :data-testid="`count-${status}`">{{ summarizeStatuses(linesOf(rows))[status] }}</span>
          </li>
        </ul>

        <table class="siris-recon__table">
          <caption>
            Hasil rekonsiliasi untuk {{ linesOf(rows).length }} material
          </caption>
          <thead>
            <tr>
              <th scope="col">
                Material
              </th>
              <th scope="col">
                Status
              </th>
              <th scope="col">
                Stok sistem
              </th>
              <th scope="col">
                Hitungan fisik
              </th>
              <th scope="col">
                Selisih
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in linesOf(rows)"
              :key="row.materialId"
              :data-status="row.status"
            >
              <td>{{ row.materialId }}</td>
              <td>
                <StatusBadge :variant="STATUS_VARIANTS[row.status]">
                  {{ STATUS_LABELS[row.status] }}
                </StatusBadge>
              </td>
              <td>{{ quantityText(row.systemQuantity, row.stockUom) }}</td>
              <td>{{ quantityText(row.physicalQuantity, row.countUom) }}</td>
              <td>{{ varianceText(row) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </ModuleStatusPage>
</template>

<style scoped>
.siris-recon {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.siris-recon__summary {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.siris-recon__summary li {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
.siris-recon__table {
  width: 100%;
  border-collapse: collapse;
}
.siris-recon__table caption {
  text-align: start;
  padding-block-end: 0.5rem;
  font-weight: 600;
}
.siris-recon__table th,
.siris-recon__table td {
  padding: 0.5rem 0.75rem;
  text-align: start;
  border-block-end: 1px solid var(--color-border-strong, #cbd5e1);
}
@media (max-width: 40rem) {
  .siris-recon__table {
    display: block;
    overflow-x: auto;
  }
}
</style>
