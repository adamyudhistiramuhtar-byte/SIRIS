import { afterEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import LoginPage from '../pages/LoginPage.vue';
import { sessionStore } from '../shared/session/session-context';

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/login', name: 'login', component: LoginPage }],
  });
}

async function mountLogin(query = '') {
  const router = createTestRouter();
  await router.push(`/login${query}`);
  await router.isReady();
  return mount(LoginPage, { global: { plugins: [router] } });
}

describe('LoginPage', () => {
  afterEach(() => {
    sessionStore.clearAccount();
  });

  it('mengumumkan sesi berakhir dan menghubungkan error ke field', async () => {
    const wrapper = await mountLogin('?reason=session-expired&redirect=/audit');
    const alert = wrapper.get('[role="alert"]');
    expect(alert.text()).toContain('Sesi Anda berakhir');
    expect(wrapper.get('#username').attributes('aria-describedby')).toBe('login-error');
    expect(wrapper.get('#password').attributes('aria-invalid')).toBe('true');
  });

  it('memberi nama aksesibel pada tombol tampilkan kata sandi', async () => {
    const wrapper = await mountLogin();
    const toggle = wrapper.get('button[aria-label="Tampilkan kata sandi"]');
    expect(toggle.attributes('aria-pressed')).toBe('false');
    await toggle.trigger('click');
    expect(wrapper.get('button[aria-label="Sembunyikan kata sandi"]').attributes('aria-pressed')).toBe('true');
    expect(wrapper.get('#password').attributes('type')).toBe('text');
  });
});
