import { createApp } from 'vue';
import App from './app/App.vue';
import { router } from './router/index.js';
import './assets/main.css';
import { restoreAuthenticatedSession } from './shared/session/session-context';

void restoreAuthenticatedSession().finally(() => {
  const app = createApp(App);
  app.use(router);
  app.mount('#app');
});
