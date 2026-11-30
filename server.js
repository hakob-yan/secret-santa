import express from 'express';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, process.env.DATA_DIR || './data');
const CLIENT_DIR = process.env.CLIENT_DIR ?? './public';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '';
const MAX_MESSAGE_LENGTH = Number(process.env.MAX_MESSAGE_LENGTH) || 2000;

await mkdir(DATA_DIR, { recursive: true });

const app = express();
app.use(express.json({ limit: '20kb' }));

// Minimal CORS, only when CORS_ORIGIN is set (client hosted elsewhere)
if (CORS_ORIGIN) {
  app.use((req, res, next) => {
    res.set('Access-Control-Allow-Origin', CORS_ORIGIN);
    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
}

const cleanString = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
// No slashes allowed, so the email is safe to use as a file name
const EMAIL_RE = /^[^\s@/\\]+@[^\s@/\\]+\.[^\s@/\\]+$/;

// Serialize writes per file so concurrent requests can't overwrite each other
const locks = new Map();
function withLock(key, fn) {
  const next = (locks.get(key) || Promise.resolve()).catch(() => {}).then(fn);
  locks.set(key, next);
  next.catch(() => {}).finally(() => { if (locks.get(key) === next) locks.delete(key); });
  return next;
}

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

// Write to a temp file then rename, so a crash never leaves a half-written JSON
async function writeJson(file, data) {
  const tmp = `${file}.${randomUUID()}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 2));
  await rename(tmp, file);
}

// POST /api/messages
// Body: { email: string, message: string, name?: string, wish?: string[] }
// email, name and wish are the client's query params (index.html?email=...&name=...&wish=...)
// Saved to DATA_DIR/<email>.json as { email, name, wish, messages: [...] }
app.post('/api/messages', async (req, res) => {
  const email = cleanString(req.body?.email, 254).toLowerCase();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'A valid email is required.' });

  const message = cleanString(req.body?.message, Infinity);
  if (!message) return res.status(400).json({ error: 'Message is required.' });
  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({ error: `Message is longer than ${MAX_MESSAGE_LENGTH} characters.` });
  }

  const name = cleanString(req.body?.name);
  const wishes = Array.isArray(req.body?.wish) ? req.body.wish : [];
  const wish = wishes.map((w) => cleanString(w)).filter(Boolean).slice(0, 50);
  const entry = { id: randomUUID(), createdAt: new Date().toISOString(), message };

  const file = path.join(DATA_DIR, `${email}.json`);
  try {
    await withLock(file, async () => {
      const data = (await readJson(file)) || { email, name: '', wish: [], messages: [] };
      // Keep the latest name / wishlist sent for this email
      if (name) data.name = name;
      if (wish.length) data.wish = wish;
      data.messages.push(entry);
      await writeJson(file, data);
    });
  } catch (err) {
    console.error('Failed to save message:', err);
    return res.status(500).json({ error: 'Could not save message.' });
  }
  res.status(201).json({ ok: true, id: entry.id });
});

// GET /api/messages -> { files: [ { file, data } ] } (raw contents of every JSON in DATA_DIR)
// Public: used by public/dashboard.html
app.get('/api/messages', async (_req, res) => {
  const names = (await readdir(DATA_DIR)).filter((n) => n.endsWith('.json'));
  const files = [];
  for (const file of names) {
    try {
      files.push({ file, data: JSON.parse(await readFile(path.join(DATA_DIR, file), 'utf8')) });
    } catch {
      files.push({ file, error: 'Could not parse' });
    }
  }
  res.set('Cache-Control', 'no-store');
  res.json({ files });
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

if (CLIENT_DIR) app.use(express.static(path.resolve(__dirname, CLIENT_DIR), { extensions: ['html'] }));

// Malformed JSON and other errors
app.use((err, _req, res, _next) => {
  res.status(err.status || 500).json({ error: err.status === 400 ? 'Invalid JSON.' : 'Server error.' });
});

app.listen(PORT, () => {
  console.log(`Secret Santa server on http://localhost:${PORT}`);
  console.log(`Saving messages to ${DATA_DIR}`);
  if (CLIENT_DIR) console.log(`Dashboard: http://localhost:${PORT}/dashboard`);
});
