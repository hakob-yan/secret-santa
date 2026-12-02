import { Router } from 'express';
import * as wishlistController from '../controllers/wishlistController.js';

const router = Router();

router.get('/:email', wishlistController.get);
router.put('/:email', wishlistController.update);
router.post('/:email/read', wishlistController.markRead);

export default router;
