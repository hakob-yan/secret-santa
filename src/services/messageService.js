// Business logic for Secret Santa messages. Pure domain logic: validates input,
// reads/writes the per-email JSON files, and throws AppError on failure. Has no
// knowledge of Express req/res.
import { randomUUID } from 'node:crypto';
import { readdir, readFile, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR, MAX_MESSAGE_LENGTH } from '../config.js';
import { withLock, readJson, writeJson } from '../lib/storage.js';
import { cleanString, normalizeEmail } from '../lib/validation.js';
import { badRequest, notFound, serverError } from '../lib/errors.js';

const fileFor = (email) => path.join(DATA_DIR, `${email}.json`);

// Read/unread bookkeeping. Only received entries (no direction 'out') can be
// unread: normal messages and wishlist messages. An entry without a `read`
// flag counts as unread. The summary counts are stored in the file alongside
// the flags so the JSON shows them at a glance.
const isIncoming = (m) => m.direction !== 'out';
const isWishlist = (m) => m.kind === 'wishlist';

// Each wishlist item is its own normal message marked kind:'wishlist'. The
// current wishlist is every wishlist message, in the order they appear in the
// file.
const wishEntry = (message, createdAt, read = false) =>
  ({ id: randomUUID(), createdAt, kind: 'wishlist', message, read });
// Clean wishlist input: single-line, trimmed, non-empty, at most 50 items.
const cleanWishList = (wish) => (Array.isArray(wish) ? wish : [])
  .map((w) => cleanString(typeof w === 'string' ? w.replace(/\s+/g, ' ') : w))
  .filter(Boolean).slice(0, 50);
const currentWish = (data) => (data.messages || []).filter(isWishlist).map((m) => m.message);

// Normalise before every write: upgrade old storage, recompute counts.
function syncCounts(data) {
  migrateLegacyWish(data);
  const incoming = (data.messages || []).filter(isIncoming);
  // Older received entries have no `read` flag; store it explicitly.
  incoming.forEach((m) => { if (typeof m.read !== 'boolean') m.read = false; });
  const unreadMessages = incoming.filter((m) => m.read !== true).length;
  data.unreadCount = unreadMessages;
  data.readCount = incoming.length - unreadMessages;
  return data;
}

const LEGACY_KEYS = ['wish', 'wishUnread', 'wishUpdatedAt'];
const needsWishMigration = (data) =>
  LEGACY_KEYS.some((k) => k in data) ||
  (data.messages || []).some((m) => isWishlist(m) && ('wish' in m || /\n/.test(m.message || '') || !m.message));

// Upgrade older wishlist storage to one message per item:
//  - a top-level `wish` array (+ `wishUnread` / `wishUpdatedAt` flags)
//  - a wishlist message holding several items (a `wish` array or lines of text)
// A moved top-level list is dated wishUpdatedAt, else the latest received
// message, else `fallbackDate`, else now. Returns true if anything changed.
function migrateLegacyWish(data, fallbackDate) {
  if (!needsWishMigration(data)) return false;
  const messages = (data.messages ||= []);

  // Split multi-item wishlist messages into one message per item.
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (!isWishlist(m)) continue;
    const items = cleanWishList(Array.isArray(m.wish) ? m.wish : String(m.message || '').split('\n'));
    delete m.wish;
    if (!items.length) { messages.splice(i--, 1); continue; }
    m.message = items[0];
    const extra = items.slice(1).map((text) => wishEntry(text, m.createdAt, m.read === true));
    messages.splice(i + 1, 0, ...extra);
    i += extra.length;
  }

  const legacy = Array.isArray(data.wish) ? cleanWishList(data.wish) : [];
  if (legacy.length && !messages.some(isWishlist)) {
    const lastIncoming = messages.filter(isIncoming).map((m) => m.createdAt).filter(Boolean).sort().pop();
    const createdAt = data.wishUpdatedAt || lastIncoming || fallbackDate || new Date().toISOString();
    const entries = legacy.map((text) => wishEntry(text, createdAt, data.wishUnread !== true));
    const at = messages.findIndex((m) => (m.createdAt || '') > createdAt);
    messages.splice(at < 0 ? messages.length : at, 0, ...entries);
  }

  for (const k of LEGACY_KEYS) delete data[k];
  return true;
}

// Make the wishlist messages match `items`: unchanged items keep their message
// (date, read state), new items become new unread messages, removed items'
// messages are dropped. The wishlist slots are then filled in the given order
// so reordering on the site is kept.
function setWish(data, items, createdAt = new Date().toISOString()) {
  migrateLegacyWish(data);
  const messages = (data.messages ||= []);
  if (JSON.stringify(currentWish(data)) === JSON.stringify(items)) return;

  const pool = messages.filter(isWishlist);
  const next = items.map((text) => {
    const i = pool.findIndex((m) => m.message === text);
    return i >= 0 ? pool.splice(i, 1)[0] : wishEntry(text, createdAt);
  });

  const kept = messages.filter((m) => !isWishlist(m) || next.includes(m));
  for (const m of next) if (!kept.includes(m)) kept.push(m);
  let n = 0;
  data.messages = kept.map((m) => (isWishlist(m) ? next[n++] : m));
}

const emptyRecord = (email) => ({ email, name: '', messages: [] });

// Add a message for an email, keeping the latest name / wishlist sent.
// Returns the new message id.
export async function addMessage({ email, message, name, wish }) {
  const normEmail = normalizeEmail(email);
  if (!normEmail) throw badRequest('A valid email is required.');

  const text = cleanString(message, Infinity);
  if (!text) throw badRequest('Message is required.');
  if (text.length > MAX_MESSAGE_LENGTH) {
    throw badRequest(`Message is longer than ${MAX_MESSAGE_LENGTH} characters.`);
  }

  const cleanName = cleanString(name);
  const cleanWish = cleanWishList(wish);
  const entry = { id: randomUUID(), createdAt: new Date().toISOString(), message: text, read: false };

  const file = fileFor(normEmail);
  try {
    await withLock(file, async () => {
      const data = (await readJson(file)) || emptyRecord(normEmail);
      if (cleanName) data.name = cleanName;
      if (cleanWish.length) setWish(data, cleanWish, entry.createdAt);
      data.messages.push(entry);
      await writeJson(file, syncCounts(data));
    });
  } catch (err) {
    console.error('Failed to save message:', err);
    throw serverError('Could not save message.');
  }
  return entry.id;
}

// Record an email we successfully sent, appended to the recipient's file so the
// dashboard can show it as part of the conversation. direction:'out' marks it as
// outgoing (received messages have no direction / are treated as incoming).
export async function recordSentMessage({ email, name, message, sendType, subject, providerId }) {
  const normEmail = normalizeEmail(email);
  if (!normEmail) throw badRequest('A valid recipient email is required.');
  const entry = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    message: cleanString(message, Infinity),
    direction: 'out',
    sendType: sendType || null,
    subject: subject || null,
    providerId: providerId || null,
  };
  const file = fileFor(normEmail);
  await withLock(file, async () => {
    const data = (await readJson(file)) || emptyRecord(normEmail);
    if (name) data.name = name;
    data.messages.push(entry);
    await writeJson(file, syncCounts(data));
  });
  return entry;
}

// Get the stored wishlist (and name) for an email. Missing file -> empty list.
export async function getWishlist(rawEmail) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw badRequest('Invalid email.');
  const data = await readJson(fileFor(email));
  return {
    email,
    name: (data && data.name) || '',
    wish: data ? (migrateLegacyWish(data), currentWish(data)) : [],
  };
}

// Replace the wishlist (and optionally name) for an email, preserving messages.
export async function updateWishlist(rawEmail, { wish, name } = {}) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw badRequest('A valid email is required.');
  const cleanWish = cleanWishList(wish);
  const cleanName = cleanString(name);
  const file = fileFor(email);
  return withLock(file, async () => {
    const data = (await readJson(file)) || emptyRecord(email);
    setWish(data, cleanWish);
    if (cleanName) data.name = cleanName;
    await writeJson(file, syncCounts(data));
    return { email, name: data.name, wish: currentWish(data) };
  });
}

// Raw contents of every JSON file in DATA_DIR (used by the dashboard).
export async function listAll() {
  const names = (await readdir(DATA_DIR)).filter((n) => n.endsWith('.json'));
  const files = [];
  for (const file of names) {
    const full = path.join(DATA_DIR, file);
    try {
      let data = JSON.parse(await readFile(full, 'utf8'));
      // Upgrade legacy wishlist storage in place (once per file).
      if (data && Array.isArray(data.messages) && needsWishMigration(data)) {
        data = await withLock(full, async () => {
          const fresh = await readJson(full);
          const mtime = (await stat(full)).mtime.toISOString();
          if (fresh && migrateLegacyWish(fresh, mtime)) await writeJson(full, syncCounts(fresh));
          return fresh;
        });
      }
      files.push({ file, data });
    } catch {
      files.push({ file, error: 'Could not parse' });
    }
  }
  return files;
}

// Remove an email and all of its messages.
export async function deleteEmail(rawEmail) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw badRequest('Invalid email.');
  const file = fileFor(email);
  const deleted = await withLock(file, async () => {
    try { await unlink(file); return true; }
    catch (err) { if (err.code === 'ENOENT') return false; throw err; }
  });
  if (!deleted) throw notFound('Email not found.');
}

// Remove one message; the file is removed once no messages are left.
export async function deleteMessage(rawEmail, id) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw badRequest('Invalid email.');
  const file = fileFor(email);
  const result = await withLock(file, async () => {
    const data = await readJson(file);
    if (!data || !Array.isArray(data.messages)) return 'not-found';
    const before = data.messages.length;
    data.messages = data.messages.filter((m) => m.id !== id);
    if (data.messages.length === before) return 'not-found';
    if (data.messages.length) await writeJson(file, syncCounts(data));
    else await unlink(file);
    return 'ok';
  });
  if (result === 'not-found') throw notFound('Message not found.');
}

// Mark things as read for an email. target:
//  { all: true }        every received message + the wishlist
//  { id }               one message
//  { wishlist: true }   every wishlist entry
// Returns the updated { unreadCount, readCount }.
export async function markRead(rawEmail, { all = false, id, wishlist = false } = {}) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw badRequest('Invalid email.');
  const file = fileFor(email);
  const result = await withLock(file, async () => {
    const data = await readJson(file);
    if (!data) return null;
    const messages = Array.isArray(data.messages) ? data.messages : [];
    if (id) {
      const msg = messages.find((m) => m.id === id);
      if (!msg) return null;
      msg.read = true;
    }
    if (all) messages.filter(isIncoming).forEach((m) => { m.read = true; });
    if (wishlist) messages.filter(isWishlist).forEach((m) => { m.read = true; });
    if (all || wishlist) delete data.wishUnread;
    await writeJson(file, syncCounts(data));
    return { unreadCount: data.unreadCount, readCount: data.readCount };
  });
  if (!result) throw notFound(id ? 'Message not found.' : 'Email not found.');
  return result;
}
