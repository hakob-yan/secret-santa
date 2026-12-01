// Business logic for Secret Santa messages. Pure domain logic: validates input,
// reads/writes the per-email JSON files, and throws AppError on failure. Has no
// knowledge of Express req/res.
import { randomUUID } from 'node:crypto';
import { readdir, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR, MAX_MESSAGE_LENGTH } from '../config.js';
import { withLock, readJson, writeJson } from '../lib/storage.js';
import { cleanString, normalizeEmail } from '../lib/validation.js';
import { badRequest, notFound, serverError } from '../lib/errors.js';

const fileFor = (email) => path.join(DATA_DIR, `${email}.json`);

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
  const wishes = Array.isArray(wish) ? wish : [];
  const cleanWish = wishes.map((w) => cleanString(w)).filter(Boolean).slice(0, 50);
  const entry = { id: randomUUID(), createdAt: new Date().toISOString(), message: text };

  const file = fileFor(normEmail);
  try {
    await withLock(file, async () => {
      const data = (await readJson(file)) || { email: normEmail, name: '', wish: [], messages: [] };
      if (cleanName) data.name = cleanName;
      if (cleanWish.length) data.wish = cleanWish;
      data.messages.push(entry);
      await writeJson(file, data);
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
    const data = (await readJson(file)) || { email: normEmail, name: '', wish: [], messages: [] };
    if (name) data.name = name;
    data.messages.push(entry);
    await writeJson(file, data);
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
    wish: data && Array.isArray(data.wish) ? data.wish : [],
  };
}

// Replace the wishlist (and optionally name) for an email, preserving messages.
export async function updateWishlist(rawEmail, { wish, name } = {}) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw badRequest('A valid email is required.');
  const wishes = Array.isArray(wish) ? wish : [];
  const cleanWish = wishes.map((w) => cleanString(w)).filter(Boolean).slice(0, 50);
  const cleanName = cleanString(name);
  const file = fileFor(email);
  return withLock(file, async () => {
    const data = (await readJson(file)) || { email, name: '', wish: [], messages: [] };
    data.wish = cleanWish;
    if (cleanName) data.name = cleanName;
    await writeJson(file, data);
    return { email, name: data.name, wish: data.wish };
  });
}

// Raw contents of every JSON file in DATA_DIR (used by the dashboard).
export async function listAll() {
  const names = (await readdir(DATA_DIR)).filter((n) => n.endsWith('.json'));
  const files = [];
  for (const file of names) {
    try {
      files.push({ file, data: JSON.parse(await readFile(path.join(DATA_DIR, file), 'utf8')) });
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
    if (data.messages.length) await writeJson(file, data);
    else await unlink(file);
    return 'ok';
  });
  if (result === 'not-found') throw notFound('Message not found.');
}
