import { Router } from 'express';
import * as emailController from '../controllers/emailController.js';

const router = Router();

router.get('/wishlist', emailController.wishlist);
router.post('/send', emailController.send);

export default router;
