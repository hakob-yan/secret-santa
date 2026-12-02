// HTTP glue for rendering and sending emails.
import { renderWishlistEmail, sendWishlistMessage } from '../services/emailService.js';

// POST /email/send  Body: { type: 'buddy'|'santa', name, email, body }
export async function send(req, res) {
  const id = await sendWishlistMessage({
    type: req.body?.type,
    name: req.body?.name,
    email: req.body?.email,
    body: req.body?.body,
  });
  res.status(201).json({ ok: true, id });
}

// GET /email/wishlist?type=buddy|santa&name=...&message=...
export async function wishlist(req, res) {
  try {
    const html = await renderWishlistEmail({
      type: req.query.type,
      name: req.query.name,
      message: req.query.message,
      email: req.query.email,
    });
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    console.error('Failed to render email template:', err);
    res.status(500).send('Could not render email template.');
  }
}
