// HTTP glue for messages: reads req, calls the service, shapes the response.
// Thrown AppErrors propagate to the error middleware (Express 5 auto-forwards
// rejected async handlers).
import * as messageService from '../services/messageService.js';

export async function create(req, res) {
  let id;
  try {
    id = await messageService.addMessage({
      email: req.body?.email,
      message: req.body?.message,
      name: req.body?.name,
      wish: req.body?.wish,
    });
  } catch (err) {
    // Log rejected sends so failures from specific clients (e.g. mobile mail
    // apps) show up in the server logs with what they actually sent.
    console.warn('POST /api/messages rejected:', err.message, {
      email: req.body?.email, hasMessage: Boolean(req.body?.message),
      referer: req.get('referer'), ua: req.get('user-agent'),
    });
    throw err;
  }
  res.status(201).json({ ok: true, id });
}

export async function list(_req, res) {
  const files = await messageService.listAll();
  res.set('Cache-Control', 'no-store');
  res.json({ files });
}

export async function removeEmail(req, res) {
  await messageService.deleteEmail(req.params.email);
  res.json({ ok: true });
}

export async function removeMessage(req, res) {
  await messageService.deleteMessage(req.params.email, req.params.id);
  res.json({ ok: true });
}
