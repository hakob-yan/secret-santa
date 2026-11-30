// Writes public/js/config.js from SERVER_URL so the static pages (index.html, dashboard.html)
// know where the API lives, even when they are hosted somewhere else.
// Runs automatically on server start; run alone with `npm run config`.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// e.g. https://santa.example.com (empty = same origin as the page)
export const SERVER_URL = (process.env.SERVER_URL || '').trim().replace(/\/+$/, '');

const file = path.join(__dirname, 'public', 'js', 'config.js');
await mkdir(path.dirname(file), { recursive: true });
await writeFile(file, `// Generated from SERVER_URL in .env — do not edit\nwindow.SANTA_SERVER_URL = ${JSON.stringify(SERVER_URL)};\n`);
console.log(`Wrote ${path.relative(__dirname, file)} (SERVER_URL=${SERVER_URL || 'same origin'})`);
