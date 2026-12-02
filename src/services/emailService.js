// Renders transactional email HTML from templates and sends it via the mailer.
// Only the recipient's name and the buddy's message are dynamic; the rest is
// hardcoded in the template.
import { render } from '../lib/templateEngine.js';
import { MAIL_FROM, APP_URL } from '../config.js';
import { normalizeEmail, cleanString } from '../lib/validation.js';
import { badRequest } from '../lib/errors.js';
import { sendEmail } from './mailerService.js';
import { recordSentMessage } from './messageService.js';

const DEFAULTS = {
  name: 'Name',
  message: 'Հաց կեր, ջուր խմի, տաք հագնվի, քեզ լավ նայի ու շատ չչարաճճիանաս։ Ձմեռ պապիկը հեռվից ամեն ինչ տեսնում է։ 😂',
  email: '',
};

// Build an absolute URL on APP_URL with only the truthy query params set.
function appUrl(pathname, params = {}) {
  const url = new URL(pathname, APP_URL + '/');
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value);
  }
  return url.toString();
}

// The email always comes from "Secret Santa Organizer"; the "send as" mode
// picks the subject, the text around the message, and the CTA:
//  - buddy: the buddy updated their wishlist; the CTA goes back to the buddy
//    page, where the recipient can reply.
//  - santa: their Secret Santa sent a message; the CTA goes to the gift finder
//    page, where they update their own wishlist.
const FROM_NAME = 'Secret Santa Organizer';
const SENDERS = {
  buddy: {
    label: FROM_NAME,
    subject: 'Your buddy updated their wishlist',
    intro: 'Your Secret Santa buddy has updated their wishlist. Here is what they wrote:',
    outro: 'Click the button below if you want to send a message to your buddy.',
    cta: 'Send message to buddy',
    ctaPath: '/',
  },
  santa: {
    label: FROM_NAME,
    subject: 'Your Secret Santa sent you a message',
    intro: 'Your Secret Santa buddy has sent a message to you, you can read it here:',
    outro: "Click the link below and add some stuff to your wishlist you'd like.",
    cta: 'Update your wishlist',
    ctaPath: '/giftfinder',
  },
};

// type: 'buddy' | 'santa' (defaults to santa, e.g. for the preview route).
export function renderWishlistEmail({ type, name, message, email } = {}) {
  const sender = SENDERS[type] || SENDERS.santa;
  const recipientName = name ?? DEFAULTS.name;
  const recipientEmail = email ?? DEFAULTS.email;
  return render('wishlist-notification', {
    subject: sender.subject,
    intro: sender.intro,
    outro: sender.outro,
    recipientName,
    message: message ?? DEFAULTS.message,
    ctaLabel: sender.cta,
    // All links point to our own domain, prefilled from the recipient's details.
    siteUrl: APP_URL,
    wishlistUrl: appUrl(sender.ctaPath, { email: recipientEmail, name: recipientName }),
    unsubscribeUrl: appUrl('/unsubscribe', { email: recipientEmail }),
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

  const html = await renderWishlistEmail({ type, name: toName || undefined, message, email: toEmail });

  const id = await sendEmail({
    from: `${sender.label} <${MAIL_FROM}>`,
    to: toName ? `${toName} <${toEmail}>` : toEmail,
    subject: sender.subject,
    html,
  });

  // The email is out; persist it for the dashboard. Don't fail the request if
  // only the bookkeeping write fails.
  try {
    await recordSentMessage({
      email: toEmail,
      name: toName,
      message,
      sendType: type,
      subject: sender.subject,
      providerId: id,
    });
  } catch (err) {
    console.error('Email sent but failed to record it:', err);
  }

  return id;
}
