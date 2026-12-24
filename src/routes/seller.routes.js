import { Router } from 'express';
import { verifyJwt, requireRole } from '../middleware/auth.js';
import { sellerStats, sellerOrders } from '../controllers/dashboard.controller.js';
import { ROLES } from '../constants.js';

const router = Router();

router.use(verifyJwt, requireRole(ROLES.SELLER));

router.get('/stats', sellerStats);
router.get('/orders', sellerOrders);

export default router;