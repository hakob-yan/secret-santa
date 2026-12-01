// Low-level email delivery via Resend. The Resend client is created lazily so
// the app still boots (and the dashboard still loads) when no key is set.
import { Resend } from 'resend';
import { RESEND_API_KEY } from '../config.js';
import { serverError } from '../lib/errors.js';

let client = null;
function getClient() {
  if (!RESEND_API_KEY) {
    throw serverError('Email is not configured (set RESEND_API_KEY in .env).');
  }
  if (!client) client = new Resend(RESEND_API_KEY);
  return client;
}

// Send one email. Returns the provider message id. Throws AppError on failure.
export async function sendEmail({ from, to, subject, html, replyTo }) {
  const resend = getClient();
  const { data, error } = await resend.emails.send({
    from,
    to,
    subject,
    html,
    ...(replyTo ? { replyTo } : {}),
  });
  if (error) {
    console.error('Resend send failed:', error);
    throw serverError(error.message || 'Could not send email.');
  }
  return data?.id || null;
}
