import { createApp } from '../server/app.mjs';

// Only the one-click launcher owns this lifetime. npm start remains a persistent server.
const app = await createApp({ env: { ...process.env, SERVE_STATIC: 'true' } });
let lastSeen = Date.now();
app.addHook('onRequest', async () => {
  lastSeen = Date.now();
});
await app.listen({ host: '127.0.0.1', port: 4188 });
const idle = setInterval(() => {
  if (Date.now() - lastSeen < 120_000) return;
  clearInterval(idle);
  void app.close();
}, 15_000);
