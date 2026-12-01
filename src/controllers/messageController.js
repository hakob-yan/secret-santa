// HTTP glue for messages: reads req, calls the service, shapes the response.
// Thrown AppErrors propagate to the error middleware (Express 5 auto-forwards
// rejected async handlers).
import * as messageService from '../services/messageService.js';

export async function create(req, res) {
  const id = await messageService.addMessage({
    email: req.body?.email,
    message: req.body?.message,
    name: req.body?.name,
    wish: req.body?.wish,
  });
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
