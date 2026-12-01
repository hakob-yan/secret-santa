// Central configuration: paths and tunables derived once and shared app-wide.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Importing write-config also (re)generates public/js/config.js from SERVER_URL.
import { SERVER_URL } from '../write-config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT_DIR = path.join(__dirname, '..');
export const PORT = Number(process.env.PORT) || 4567;
export const DATA_DIR = path.join(ROOT_DIR, 'data');     // one JSON file per email
export const PUBLIC_DIR = path.join(ROOT_DIR, 'public'); // client + dashboard
export const EMAILS_DIR = path.join(ROOT_DIR, 'emails'); // HTML email templates
export const MAX_MESSAGE_LENGTH = 2000;

// Resend email delivery
export const RESEND_API_KEY = (process.env.RESEND_API_KEY || '').trim();
export const MAIL_FROM = (process.env.MAIL_FROM || 'onboarding@resend.dev').trim();

// Public site URL that links inside emails point to (buttons, images,
// unsubscribe). Absolute, no trailing slash.
export const APP_URL = (process.env.APP_URL || 'https://secretsantaorganizer.ankakhutyun.org')
  .trim().replace(/\/+$/, '');

export { SERVER_URL };
