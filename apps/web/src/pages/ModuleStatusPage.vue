<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AlertBanner from '../components/primitives/AlertBanner.vue';
import BaseButton from '../components/primitives/BaseButton.vue';
import StatusBadge from '../components/primitives/StatusBadge.vue';
import {
  PAGE_ACCESS,
  ROLE_LABELS,
  USER_ROLES,
  canViewPage,
  isViewOnlyPage,
} from '../shared/access/access-matrix';
import {
  DEPENDENCY_STATE_LABELS,
  getModuleDefinition,
  type DependencyState,
} from '../shared/modules/module-registry';
import { sessionStore } from '../shared/session/session-context';

// Halaman modul user-facing yang belum memiliki layar khusus (SRS-62).
// Batas:
// - Halaman ini TIDAK menampilkan data simulasi dan TIDAK menjalankan aksi. Tanpa `loader`, ia
//   hanya menampilkan status integrasi yang jujur (PARTIAL atau BLOCKED) dan kebutuhan yang
//   belum terpenuhi. Itu bukan bukti bahwa fitur selesai.
// - `loader` disediakan agar adapter API nanti dapat dipasang tanpa mengubah halaman. Keadaan
//   loading, empty, dan error di bawah hanya berlaku bila loader diberikan.
// - Pembatasan role di sini hanya tampilan. Server tetap otoritas akses.
// - Pesan error sengaja generik; objek error atau pesan server tidak ditampilkan.
type ViewState = 'unauthorized' | 'loading' | 'empty' | 'error' | 'ready' | 'unavailable';

const props = defineProps<{
  loader?: () => Promise<readonly unknown[]>;
  // Asal data dari loader. Hanya SIMULATED yang dikenal: data tidak pernah dinyatakan sebagai
  // data backend dari halaman ini. Tanpa pernyataan, label sumber tetap "belum dinyatakan".
  dataSource?: 'SIMULATED';
}>();

const route = useRoute();
const ucId = computed(() => (route.meta.ucId as string | undefined) ?? '');
const title = computed(() => (route.meta.title as string | undefined) ?? ucId.value);
const description = computed(() => (route.meta.description as string | undefined) ?? '');
const definition = computed(() => getModuleDefinition(ucId.value));
const viewOnly = computed(() => isViewOnlyPage(ucId.value));
const allowed = computed(() => canViewPage(sessionStore.state.role, ucId.value, sessionStore.state.mode));
const roleLabels = computed(() =>
  USER_ROLES.filter((role) => (PAGE_ACCESS[role] as readonly string[]).includes(ucId.value)).map(
    (role) => ROLE_LABELS[role],
  ),
);

const sourceLabel = computed(() => {
  if (state.value !== 'ready') return 'belum terhubung';
  return props.dataSource === 'SIMULATED' ? 'SIMULATED, bukan data backend' : 'belum dinyatakan';
});

const state = ref<ViewState>('unavailable');
const rows = ref<readonly unknown[]>([]);
let requestId = 0;
let unmounted = false;

async function load(): Promise<void> {
  const current = ++requestId;
  rows.value = [];
  if (!allowed.value) {
    state.value = 'unauthorized';
    return;
  }
  if (!props.loader) {
    state.value = 'unavailable';
    return;
  }
  state.value = 'loading';
  try {
    const result = await props.loader();
    if (unmounted || current !== requestId) return;
    rows.value = result;
    state.value = result.length === 0 ? 'empty' : 'ready';
  } catch {
    if (unmounted || current !== requestId) return;
    state.value = 'error';
  }
}

watch(
  () => [allowed.value, props.loader, ucId.value] as const,
  () => {
    void load();
  },
  { immediate: true },
);

// Pergantian akun, role, gudang, atau mode membuang data dan hasil request lama, lalu memuat
// ulang. Respons lama yang datang terlambat diabaikan oleh requestId di load().
const stopContextReset = sessionStore.onContextReset(() => {
  void load();
});

onBeforeUnmount(() => {
  unmounted = true;
  stopContextReset();
});

function dependencyVariant(value: DependencyState): 'success' | 'warning' | 'danger' | 'info' {
  if (value === 'TERSEDIA') return 'success';
  if (value === 'MENUNGGU_REVIEW') return 'info';
  if (value === 'KEPUTUSAN_TERBUKA') return 'warning';
  return 'danger';
}
</script>

<template>
  <div class="siris-module">
    <header>
      <p class="siris-module__uc">
        {{ ucId }}
      </p>
      <h1 class="siris-module__title">
        {{ title }}
      </h1>
      <p
        v-if="description"
        class="siris-module__lead"
      >
        {{ description }}
      </p>
      <div class="siris-module__badges">
        <StatusBadge
          v-if="viewOnly"
          variant="neutral"
        >
          Hanya lihat (UJI)
        </StatusBadge>
        <StatusBadge
          v-if="definition"
          :variant="definition.status === 'PARTIAL' ? 'warning' : 'danger'"
          data-testid="integration-status"
        >
          Integrasi: {{ definition.status }}
        </StatusBadge>
        <StatusBadge
          variant="neutral"
          data-testid="data-source"
        >
          Sumber data: {{ sourceLabel }}
        </StatusBadge>
      </div>
      <p
        v-if="roleLabels.length > 0"
        class="siris-module__roles"
      >
        Terlihat untuk: {{ roleLabels.join(', ') }}. Pembatasan ini hanya tampilan; server tetap
        menentukan akses.
      </p>
    </header>

    <AlertBanner
      v-if="state === 'unauthorized'"
      variant="danger"
      title="Akses ditolak"
    >
      Peran atau mode aktif tidak memiliki izin untuk halaman ini.
    </AlertBanner>

    <p
      v-else-if="state === 'loading'"
      role="status"
      class="siris-module__loading"
    >
      Memuat data…
    </p>

    <p
      v-else-if="state === 'empty'"
      class="siris-module__empty"
    >
      Belum ada data untuk ditampilkan.
    </p>

    <template v-else-if="state === 'error'">
      <AlertBanner
        variant="danger"
        title="Data gagal dimuat"
      >
        Terjadi kesalahan saat memuat data. Tidak ada data yang ditampilkan.
      </AlertBanner>
      <div>
        <BaseButton
          variant="secondary"
          @click="load"
        >
          Coba lagi
        </BaseButton>
      </div>
    </template>

    <section
      v-else-if="state === 'ready'"
      aria-label="Data halaman"
    >
      <AlertBanner
        v-if="dataSource === 'SIMULATED'"
        variant="warning"
        title="Data SIMULATED"
      >
        Data ini simulasi, bukan data backend, dan bukan bukti persistence maupun integrasi.
      </AlertBanner>
      <slot
        name="ready"
        :rows="rows"
      >
        <p>{{ rows.length }} baris dimuat dari loader halaman.</p>
      </slot>
    </section>

    <template v-else>
      <AlertBanner
        variant="warning"
        :title="`Integrasi belum tersedia (${definition?.status ?? 'BLOCKED'})`"
      >
        Halaman ini belum menampilkan data apa pun. Tidak ada data simulasi, tidak ada aksi yang
        dijalankan, dan mode ACTUAL belum diaktifkan.
        <template v-if="definition">
          {{ definition.summary }}
        </template>
      </AlertBanner>
    </template>

    <section
      v-if="definition"
      class="siris-module__section"
      aria-labelledby="siris-module-deps"
    >
      <h2
        id="siris-module-deps"
        class="siris-module__heading"
      >
        Kebutuhan integrasi
      </h2>
      <ul class="siris-module__list">
        <li
          v-for="dependency in definition.dependencies"
          :key="dependency.label"
        >
          <StatusBadge :variant="dependencyVariant(dependency.state)">
            {{ DEPENDENCY_STATE_LABELS[dependency.state] }}
          </StatusBadge>
          <strong>{{ dependency.label }}.</strong>
          {{ dependency.note }}
        </li>
      </ul>
    </section>

    <section
      v-if="definition && definition.unavailableActions.length > 0"
      class="siris-module__section"
      aria-labelledby="siris-module-actions"
    >
      <h2
        id="siris-module-actions"
        class="siris-module__heading"
      >
        Aksi yang belum tersedia
      </h2>
      <ul class="siris-module__list">
        <li
          v-for="action in definition.unavailableActions"
          :key="action.label"
        >
          <strong>{{ action.label }}.</strong>
          {{ action.reason }}
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.siris-module {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}
.siris-module__uc {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 700;
}
.siris-module__title {
  margin: 0.25rem 0 0.5rem;
  font-size: 1.5rem;
  font-weight: 700;
}
.siris-module__lead,
.siris-module__roles,
.siris-module__loading,
.siris-module__empty {
  margin: 0;
}
.siris-module__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-block: 0.75rem;
}
.siris-module__section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.siris-module__heading {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
}
.siris-module__list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.siris-module__list li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.5rem;
}
</style>
