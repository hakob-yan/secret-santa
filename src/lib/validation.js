// Input validation / sanitisation helpers, shared by services.

export const cleanString = (v, max = 200) =>
  (typeof v === 'string' ? v.trim().slice(0, max) : '');

// No slashes allowed, so a normalised email is safe to use as a file name.
export const EMAIL_RE = /^[^\s@/\\]+@[^\s@/\\]+\.[^\s@/\\]+$/;

// Normalise to a valid email (lowercased), or return null if it is not valid.
export function normalizeEmail(raw) {
  const email = cleanString(raw, 254).toLowerCase();
  return EMAIL_RE.test(email) ? email : null;
}
