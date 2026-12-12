import { createApp } from 'vue';
import App from './app/App.vue';
import { router } from './router/index.js';
import './assets/main.css';
import { restoreAuthenticatedSession, sessionStore } from './shared/session/session-context';
import { setUnauthorizedHandler } from './shared/api/client';

setUnauthorizedHandler(() => {
  sessionStore.clearAccount();
  const current = router.currentRoute.value;
  if (current.name === 'login') return;
  void router.replace({
    name: 'login',
    query: {
      reason: 'session-expired',
      ...(current.fullPath && current.fullPath !== '/' ? { redirect: current.fullPath } : {}),
    },
  });
});

void restoreAuthenticatedSession().finally(() => {
  const app = createApp(App);
  app.use(router);
  app.mount('#app');
});
