// Tiny HTML template engine. Templates live in emails/*.html and use {{key}}
// placeholders. Every value is HTML-escaped, so params are safe to fill from
// untrusted input.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { EMAILS_DIR } from '../config.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

// Cache template strings so each file is read from disk only once.
const templateCache = new Map();
async function loadTemplate(name) {
  if (!templateCache.has(name)) {
    templateCache.set(name, await readFile(path.join(EMAILS_DIR, `${name}.html`), 'utf8'));
  }
  return templateCache.get(name);
}

// Replace {{key}} with the escaped param (missing keys render empty).
function fill(tpl, params) {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => escapeHtml(params[key]));
}

// Load a template by name and render it with the given params.
export async function render(name, params = {}) {
  const tpl = await loadTemplate(name);
  return fill(tpl, params);
}
