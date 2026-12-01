// Writes public/js/config.js from SERVER_URL so the static pages (index.html, dashboard.html)
// know where the API lives, even when they are hosted somewhere else.
// Runs automatically on server start; run alone with `npm run config`.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// e.g. https://santa.example.com (empty = same origin as the page)
export const SERVER_URL = (process.env.SERVER_URL || '').trim().replace(/\/+$/, '');

// A scheme-less value like "localhost:4567" makes the browser's fetch() fail
// ("Failed to fetch"), because it is not a valid absolute URL. Catch it early.
if (SERVER_URL && !/^https?:\/\//i.test(SERVER_URL)) {
  console.warn(
    `⚠️  SERVER_URL="${SERVER_URL}" has no http(s):// scheme. The pages' fetch() calls will fail.\n` +
    `    Use a full URL (e.g. http://${SERVER_URL}) or leave SERVER_URL empty for same-origin.`
  );
}

const file = path.join(__dirname, 'public', 'js', 'config.js');
await mkdir(path.dirname(file), { recursive: true });
await writeFile(file, `// Generated from SERVER_URL in .env — do not edit\nwindow.SANTA_SERVER_URL = ${JSON.stringify(SERVER_URL)};\n`);
console.log(`Wrote ${path.relative(__dirname, file)} (SERVER_URL=${SERVER_URL || 'same origin'})`);
