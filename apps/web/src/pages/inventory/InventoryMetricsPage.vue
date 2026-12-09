<script setup lang="ts">
import { computed } from 'vue';
import type { InventoryMetricsScreenDto } from '@siris/contracts';
import AlertBanner from '../../components/primitives/AlertBanner.vue';
import ModuleStatusPage from '../ModuleStatusPage.vue';
import metricsFixture from '../../../../../database/fixtures/uji/inventory-metrics-screen.proposed-0.1.json';
import {
  AMBIGUOUS_ORDER_TEXT,
  INSUFFICIENT_TEXT,
  toGroups,
  type MetricsGroupView,
} from '../../shared/inventory-metrics/inventory-metrics-screen';

// UI-14 /inventory/metrics (UC-14, SRS-67). Hanya lihat pada baseline UJI.
// Batas:
// - Sumber bawaan adalah fixture SIMULATED dari PR #60 (Draft) di sisi klien, bukan API. Tidak ada
//   bukti integrasi atau persistence.
// - Bentuk data belum sama dengan DOC-09 InventoryMetric (API-16); pemetaannya OPEN. Persen tidak
//   dibulatkan karena aturan pembulatan belum diputuskan.
// - Keadaan loading, empty, error, dan pembatasan role ditangani ModuleStatusPage.
// - `loader` dapat diinjeksi agar halaman dapat diuji tanpa layanan nyata.
const props = defineProps<{ loader?: () => Promise<readonly unknown[]> }>();

const defaultScreen = metricsFixture.screens.metrics_result.body as unknown as InventoryMetricsScreenDto;
const defaultLoader = (): Promise<readonly unknown[]> => Promise.resolve(toGroups(defaultScreen));
const effectiveLoader = computed(() => props.loader ?? defaultLoader);

function groupsOf(rows: readonly unknown[]): MetricsGroupView[] {
  return rows as MetricsGroupView[];
}
</script>

<template>
  <ModuleStatusPage
    :loader="effectiveLoader"
    data-source="SIMULATED"
  >
    <template #ready="{ rows }">
      <div class="siris-metrics">
        <AlertBanner
          variant="info"
          title="Hanya lihat, tidak terikat gudang aktif"
        >
          Fixture ini tidak difilter menurut gudang yang sedang aktif. Bentuk data belum sama dengan
          DOC-09 InventoryMetric (pemetaan masih OPEN). Persen tidak dibulatkan dan I-REPEAT belum
          ada karena definisi periodenya belum diputuskan.
        </AlertBanner>

        <section
          v-for="group in groupsOf(rows)"
          :key="group.cutoffId"
          class="siris-metrics__group"
          :aria-label="`Metrik untuk cutoff ${group.cutoffId}`"
          :data-ambiguous="group.ambiguousOrder"
        >
          <h2 class="siris-metrics__heading">
            Cutoff {{ group.cutoffId }}
          </h2>
          <p class="siris-metrics__meta">
            Versi aturan {{ group.ruleVersion }}. Run terbaru:
            <span data-testid="latest-run">{{ group.latestRunId ?? 'tidak dipilih' }}</span>.
            Riwayat: {{ group.historyRunIds.length }} run.
          </p>

          <AlertBanner
            v-if="group.ambiguousOrder"
            variant="warning"
            title="Urutan commit belum pasti"
          >
            {{ AMBIGUOUS_ORDER_TEXT }}
          </AlertBanner>

          <template v-else>
            <dl class="siris-metrics__ratios">
              <div>
                <dt>I-EXACT</dt>
                <dd data-testid="i-exact">
                  {{ group.iExact ?? INSUFFICIENT_TEXT }}
                </dd>
              </div>
              <div>
                <dt>I-COVER</dt>
                <dd data-testid="i-cover">
                  {{ group.iCover ?? INSUFFICIENT_TEXT }}
                </dd>
              </div>
            </dl>

            <p
              v-if="group.iVar === null || group.iVar.insufficient"
              data-testid="i-var-insufficient"
            >
              I-VAR: {{ INSUFFICIENT_TEXT }}.
            </p>
            <table
              v-else
              class="siris-metrics__table"
            >
              <caption>
                I-VAR per material
              </caption>
              <thead>
                <tr>
                  <th scope="col">
                    Material
                  </th>
                  <th scope="col">
                    I-VAR
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="item in group.iVar.items"
                  :key="item.materialId"
                >
                  <td>{{ item.materialId }}</td>
                  <td>{{ item.value }}</td>
                </tr>
              </tbody>
            </table>

            <template v-if="group.iVar !== null && group.iVar.excluded.length > 0">
              <p class="siris-metrics__meta">
                Material yang tidak dihitung pada I-VAR:
              </p>
              <ul data-testid="excluded">
                <li
                  v-for="item in group.iVar.excluded"
                  :key="item.materialId"
                >
                  {{ item.materialId }}: {{ item.label }}
                </li>
              </ul>
            </template>
          </template>
        </section>
      </div>
    </template>
  </ModuleStatusPage>
</template>

<style scoped>
.siris-metrics {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}
.siris-metrics__group {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.siris-metrics__heading {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
}
.siris-metrics__meta {
  margin: 0;
}
.siris-metrics__ratios {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: 0.75rem 1.5rem;
  margin: 0;
}
.siris-metrics__ratios dt {
  font-size: 0.75rem;
  font-weight: 600;
}
.siris-metrics__ratios dd {
  margin: 0.125rem 0 0;
}
.siris-metrics__table {
  width: 100%;
  border-collapse: collapse;
}
.siris-metrics__table caption {
  text-align: start;
  padding-block-end: 0.5rem;
  font-weight: 600;
}
.siris-metrics__table th,
.siris-metrics__table td {
  padding: 0.5rem 0.75rem;
  text-align: start;
  border-block-end: 1px solid var(--color-border-strong, #cbd5e1);
}
@media (max-width: 40rem) {
  .siris-metrics__table {
    display: block;
    overflow-x: auto;
  }
}
</style>
