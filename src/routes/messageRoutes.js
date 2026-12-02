import { Router } from 'express';
import * as messageController from '../controllers/messageController.js';

const router = Router();

router.post('/', messageController.create);
router.get('/', messageController.list);
router.post('/:email/read', messageController.markAllRead);
router.post('/:email/:id/read', messageController.markMessageRead);
router.delete('/:email', messageController.removeEmail);
router.delete('/:email/:id', messageController.removeMessage);

export default router;
