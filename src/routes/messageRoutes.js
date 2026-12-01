import { Router } from 'express';
import * as messageController from '../controllers/messageController.js';

const router = Router();

router.post('/', messageController.create);
router.get('/', messageController.list);
router.delete('/:email', messageController.removeEmail);
router.delete('/:email/:id', messageController.removeMessage);

export default router;
