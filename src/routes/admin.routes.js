import { Router } from 'express';
import { verifyJwt, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { updateUserSchema } from '../validators/admin.validators.js';
import {
  adminStats,
  adminOrders,
  adminPayments,
  adminUsers,
  updateUser,
} from '../controllers/admin.controller.js';
import { ROLES } from '../constants.js';

const router = Router();

router.use(verifyJwt, requireRole(ROLES.ADMIN));

router.get('/ping', (req, res) => res.json({ ok: true, admin: req.user.email }));
router.get('/stats', adminStats);
router.get('/orders', adminOrders);
router.get('/payments', adminPayments);
router.get('/users', adminUsers);
router.patch('/users/:id', validate(updateUserSchema), updateUser);

export default router;