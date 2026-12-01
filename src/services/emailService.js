// Renders transactional email HTML from templates and sends it via the mailer.
// Only the recipient's name and the buddy's message are dynamic; the rest is
// hardcoded in the template.
import { render } from '../lib/templateEngine.js';
import { MAIL_FROM } from '../config.js';
import { normalizeEmail, cleanString } from '../lib/validation.js';
import { badRequest } from '../lib/errors.js';
import { sendEmail } from './mailerService.js';

const DEFAULTS = {
  name: 'Հակոբ Հակոբյան',
  message: 'Հաց կեր, ջուր խմի, տաք հագնվի, քեզ լավ նայի ու շատ չչարաճճիանաս։ Ձմեռ պապիկը հեռվից ամեն ինչ տեսնում է։ 😂',
};

// Who the email appears to come from, per "send as" mode.
const SENDERS = {
  buddy: { label: 'Your Secret Santa Buddy', subject: 'Update your wishlist' },
  santa: { label: 'Secret Santa 🎅', subject: 'A message from Secret Santa' },
};

export function renderWishlistEmail({ name, message } = {}) {
  return render('wishlist-notification', {
    recipientName: name ?? DEFAULTS.name,
    message: message ?? DEFAULTS.message,
  });
}

// Validate input, render the email, and send it as "buddy" or "santa".
// { type, name, email, body } -> message id. Throws AppError on bad input.
export async function sendWishlistMessage({ type, name, email, body }) {
  const sender = SENDERS[type];
  if (!sender) throw badRequest('Choose who to send as (buddy or santa).');

  const toEmail = normalizeEmail(email);
  if (!toEmail) throw badRequest('A valid recipient email is required.');

  const toName = cleanString(name);
  const message = cleanString(body, 2000);
  if (!message) throw badRequest('Message body is required.');

  const html = await renderWishlistEmail({ name: toName || undefined, message });

  return sendEmail({
    from: `${sender.label} <${MAIL_FROM}>`,
    to: toName ? `${toName} <${toEmail}>` : toEmail,
    subject: sender.subject,
    html,
  });
}
