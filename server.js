import express from 'express';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SERVER_URL } from './write-config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT) || 4567;
const DATA_DIR = path.join(__dirname, 'data');     // one JSON file per email
const PUBLIC_DIR = path.join(__dirname, 'public'); // client + dashboard
const EMAILS_DIR = path.join(__dirname, 'emails'); // HTML email templates
const MAX_MESSAGE_LENGTH = 2000;

await mkdir(DATA_DIR, { recursive: true });

// ---------- Tiny HTML template engine ----------
// Templates live in emails/*.html and use {{key}} placeholders.
// Every value is HTML-escaped, so params are safe to fill from untrusted input.
const escapeHtml = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Cache compiled template strings so we only read each file from disk once
const templateCache = new Map();
async function loadTemplate(name) {
  if (!templateCache.has(name)) {
    const file = path.join(EMAILS_DIR, `${name}.html`);
    templateCache.set(name, await readFile(file, 'utf8'));
  }
  return templateCache.get(name);
}

// Replace {{key}} with the escaped param (missing keys render empty)
function renderTemplate(tpl, params) {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => escapeHtml(params[key]));
}

const app = express();
app.use(express.json({ limit: '20kb' }));

// CORS: accept requests from any origin
app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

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

// Resolve the data file for an email from the URL, or null if the email is not valid
function fileForEmail(raw) {
  const email = cleanString(raw, 254).toLowerCase();
  return EMAIL_RE.test(email) ? path.join(DATA_DIR, `${email}.json`) : null;
}

// DELETE /api/messages/:email -> remove an email and all its messages
app.delete('/api/messages/:email', async (req, res) => {
  const file = fileForEmail(req.params.email);
  if (!file) return res.status(400).json({ error: 'Invalid email.' });
  const deleted = await withLock(file, async () => {
    try { await unlink(file); return true; } catch (err) { if (err.code === 'ENOENT') return false; throw err; }
  });
  if (!deleted) return res.status(404).json({ error: 'Email not found.' });
  res.json({ ok: true });
});

// DELETE /api/messages/:email/:id -> remove one message (the file is removed when no messages are left)
app.delete('/api/messages/:email/:id', async (req, res) => {
  const file = fileForEmail(req.params.email);
  if (!file) return res.status(400).json({ error: 'Invalid email.' });
  const result = await withLock(file, async () => {
    const data = await readJson(file);
    if (!data || !Array.isArray(data.messages)) return 'not-found';
    const before = data.messages.length;
    data.messages = data.messages.filter((m) => m.id !== req.params.id);
    if (data.messages.length === before) return 'not-found';
    if (data.messages.length) await writeJson(file, data);
    else await unlink(file);
    return 'ok';
  });
  if (result === 'not-found') return res.status(404).json({ error: 'Message not found.' });
  res.json({ ok: true });
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// GET /email/wishlist -> render the wishlist notification email as HTML.
// Only the recipient's name and the buddy's message are dynamic; everything
// else (party details, links, images) is hardcoded in the template.
//   /email/wishlist?name=Hakob&message=Merry%20Christmas!
// Defaults match the original sample so the page is viewable with no params.
app.get('/email/wishlist', async (req, res) => {
  const params = {
    recipientName: req.query.name ?? 'Հակոբ Հակոբյան',
    message:       req.query.message ?? 'Հաց կեր, ջուր խմի, տաք հագնվի, քեզ լավ նայի ու շատ չչարաճճիանաս։ Ձմեռ պապիկը հեռվից ամեն ինչ տեսնում է։ 😂',
  };
  try {
    const tpl = await loadTemplate('wishlist-notification');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.send(renderTemplate(tpl, params));
  } catch (err) {
    console.error('Failed to render email template:', err);
    res.status(500).send('Could not render email template.');
  }
});

app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

// Malformed JSON and other errors
app.use((err, _req, res, _next) => {
  res.status(err.status || 500).json({ error: err.status === 400 ? 'Invalid JSON.' : 'Server error.' });
});

app.listen(PORT, () => {
  console.log(`Secret Santa server on http://localhost:${PORT}${SERVER_URL ? ` (public: ${SERVER_URL})` : ''}`);
  console.log(`Saving messages to ${DATA_DIR}`);
  console.log(`Dashboard: http://localhost:${PORT}/dashboard`);
});
