// HTTP glue for rendering email previews.
import { renderWishlistEmail } from '../services/emailService.js';

// GET /email/wishlist?name=...&message=...
export async function wishlist(req, res) {
  try {
    const html = await renderWishlistEmail({
      name: req.query.name,
      message: req.query.message,
    });
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    console.error('Failed to render email template:', err);
    res.status(500).send('Could not render email template.');
  }
}
