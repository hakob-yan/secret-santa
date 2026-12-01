import { Router } from 'express';
import * as emailController from '../controllers/emailController.js';

const router = Router();

router.get('/wishlist', emailController.wishlist);

export default router;
