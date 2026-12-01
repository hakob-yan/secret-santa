// Entrypoint: ensure storage exists, build the app, start listening.
import { createApp } from './src/app.js';
import { PORT, DATA_DIR, SERVER_URL } from './src/config.js';
import { ensureDir } from './src/lib/storage.js';

await ensureDir(DATA_DIR);

const app = createApp();

app.listen(PORT, () => {
  console.log(`Secret Santa server on http://localhost:${PORT}${SERVER_URL ? ` (public: ${SERVER_URL})` : ''}`);
  console.log(`Saving messages to ${DATA_DIR}`);
  console.log(`Dashboard: http://localhost:${PORT}/dashboard`);
});
