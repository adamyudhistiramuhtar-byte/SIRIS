<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Lock, User, Eye, EyeOff, AlertCircle } from 'lucide-vue-next';
import { apiClient, ApiClientError } from '../shared/api/client';
import { sessionStore } from '../shared/session/session-context';
import { safeInternalRedirect } from '../shared/navigation/safe-redirect';
import type { AuthSessionResponse } from '@siris/contracts';

const route = useRoute();
const router = useRouter();

const username = ref('');
const password = ref('');
const showPassword = ref(false);
const errorMessage = ref(
  route.query.reason === 'session-expired'
    ? 'Sesi Anda berakhir. Silakan masuk kembali untuk melanjutkan.'
    : '',
);
const isLoading = ref(false);

async function handleSubmit() {
  errorMessage.value = '';

  if (!username.value.trim() || !password.value.trim()) {
    errorMessage.value = 'Nama pengguna dan kata sandi wajib diisi.';
    return;
  }

  isLoading.value = true;
  try {
    const response = await apiClient.post<AuthSessionResponse>(
      '/auth/login',
      { username: username.value.trim(), password: password.value },
      { responseFormat: 'envelope' },
    );
    const actor = response.data.actor;
    const result = sessionStore.setAccount({
      accountId: actor.account_id,
      displayName: actor.display_name,
      role: actor.role,
      warehouses: actor.warehouses,
      activeWarehouseId: actor.warehouses[0]?.id ?? null,
      mode: 'UJI',
    });
    if (!result.ok) throw new Error('Konteks akun UJI tidak valid.');
    await router.replace(safeInternalRedirect(router.currentRoute.value.query.redirect));
  } catch (error) {
    if (error instanceof ApiClientError && error.statusCode === 401) {
      // A failed account switch for the new credentials must not leave the prior
      // account context active in the browser.
      sessionStore.clearAccount();
      errorMessage.value = 'Nama pengguna atau kata sandi tidak sesuai.';
    } else {
      errorMessage.value =
        error instanceof ApiClientError && error.statusCode === 503
          ? 'Autentikasi UJI belum diaktifkan atau belum siap pada server.'
          : 'Login gagal. Periksa koneksi server dan konfigurasi UJI.';
    }
  } finally {
    isLoading.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-siris-canvas flex flex-col justify-center py-12 sm:px-6 lg:px-8">
    <div class="sm:mx-auto sm:w-full sm:max-w-md text-center">
      <!-- Teks SIRIS murni tanpa logo -->
      <h1 class="text-3xl font-bold tracking-tight text-siris-primary">
        SIRIS
      </h1>
      <p class="mt-1 text-sm font-medium text-siris-ink">
        Sistem Informasi Rekonsiliasi & Inbound
      </p>
      <p class="text-xs text-siris-muted">
        PT Harina Chemicals Industry — Capstone 42
      </p>
    </div>

    <div class="mt-6 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
      <div class="bg-siris-card py-8 px-6 shadow-sm rounded-lg border border-siris-border sm:px-8">
        <!-- Error Notice -->
        <div
          v-if="errorMessage"
          id="login-error"
          class="mb-4 p-3 rounded bg-siris-danger-bg border border-siris-danger flex items-start gap-2 text-xs text-siris-danger"
          role="alert"
        >
          <AlertCircle
            class="w-4 h-4 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>{{ errorMessage }}</span>
        </div>

        <form
          class="space-y-4"
          :aria-busy="isLoading"
          @submit.prevent="handleSubmit"
        >
          <div>
            <label
              for="username"
              class="block text-xs font-semibold text-siris-ink uppercase tracking-wider"
            >
              Nama Pengguna
            </label>
            <div class="mt-1 relative rounded-md">
              <div
                class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-siris-muted"
              >
                <User
                  class="h-4 w-4"
                  aria-hidden="true"
                />
              </div>
              <input
                id="username"
                v-model="username"
                type="text"
                required
                autocomplete="username"
                :aria-invalid="errorMessage ? 'true' : undefined"
                :aria-describedby="errorMessage ? 'login-error' : undefined"
                class="block w-full pl-9 pr-3 py-2 text-sm border border-siris-border rounded focus:outline-none focus:ring-2 focus:ring-siris-primary focus:border-siris-primary"
                placeholder="Masukkan username"
              >
            </div>
          </div>

          <div>
            <label
              for="password"
              class="block text-xs font-semibold text-siris-ink uppercase tracking-wider"
            >
              Kata Sandi
            </label>
            <div class="mt-1 relative rounded-md">
              <div
                class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-siris-muted"
              >
                <Lock
                  class="h-4 w-4"
                  aria-hidden="true"
                />
              </div>
              <input
                id="password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                required
                autocomplete="current-password"
                :aria-invalid="errorMessage ? 'true' : undefined"
                :aria-describedby="errorMessage ? 'login-error' : undefined"
                class="block w-full pl-9 pr-10 py-2 text-sm border border-siris-border rounded focus:outline-none focus:ring-2 focus:ring-siris-primary focus:border-siris-primary"
                placeholder="Masukkan kata sandi"
              >
              <button
                type="button"
                class="absolute inset-y-0 right-0 pr-3 flex items-center text-siris-muted hover:text-siris-ink focus:outline-none focus:ring-2 focus:ring-siris-primary rounded"
                :aria-label="showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'"
                :aria-pressed="showPassword"
                @click="showPassword = !showPassword"
              >
                <EyeOff
                  v-if="showPassword"
                  class="h-4 w-4"
                  aria-hidden="true"
                />
                <Eye
                  v-else
                  class="h-4 w-4"
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          <div class="pt-2">
            <button
              type="submit"
              :disabled="isLoading"
              class="w-full flex justify-center py-2 px-4 border border-transparent rounded text-sm font-semibold text-[var(--button-primary-fg)] bg-siris-primary hover:bg-siris-primary-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-siris-primary disabled:opacity-50 transition-colors"
            >
              <span v-if="isLoading">Memproses...</span>
              <span v-else>Masuk ke Aplikasi</span>
            </button>
          </div>
        </form>

        <div class="mt-6 pt-4 border-t border-siris-border text-center">
          <p class="text-xs text-siris-muted">
            Akses UJI menggunakan sesi server. Hubungi pengelola UJI untuk memperoleh akun.
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
