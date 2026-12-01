// Atomic, per-file JSON storage with write serialisation.
// Knows nothing about messages or HTTP — just safe reads/writes on disk.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';

// Serialize writes per key (file path) so concurrent requests can't clobber.
const locks = new Map();
export function withLock(key, fn) {
  const next = (locks.get(key) || Promise.resolve()).catch(() => {}).then(fn);
  locks.set(key, next);
  next.catch(() => {}).finally(() => { if (locks.get(key) === next) locks.delete(key); });
  return next;
}

export async function ensureDir(dir) {
  await mkdir(dir, { recursive: true });
}

export async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

// Write to a temp file then rename, so a crash never leaves a half-written JSON.
export async function writeJson(file, data) {
  const tmp = `${file}.${randomUUID()}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 2));
  await rename(tmp, file);
}
