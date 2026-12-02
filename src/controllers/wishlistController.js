// HTTP glue for a person's wishlist (stored in their per-email record).
import * as messageService from '../services/messageService.js';

// GET /api/wishlist/:email -> { email, name, wish }
export async function get(req, res) {
  const wishlist = await messageService.getWishlist(req.params.email);
  res.set('Cache-Control', 'no-store');
  res.json(wishlist);
}

// PUT /api/wishlist/:email  Body: { wish: string[], name?: string }
export async function update(req, res) {
  const wishlist = await messageService.updateWishlist(req.params.email, {
    wish: req.body?.wish,
    name: req.body?.name,
  });
  res.json({ ok: true, ...wishlist });
}

// POST /api/wishlist/:email/read  -> mark the wishlist change as seen
export async function markRead(req, res) {
  const counts = await messageService.markRead(req.params.email, { wishlist: true });
  res.json({ ok: true, ...counts });
}
