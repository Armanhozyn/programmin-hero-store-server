import { Router } from 'express';
import { verifyJwt, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { checkoutSchema, statusSchema } from '../validators/order.validators.js';
import { checkout, getOrder, updateOrderStatus } from '../controllers/order.controller.js';
import { customerOrders } from '../controllers/dashboard.controller.js';
import { ROLES } from '../constants.js';

const router = Router();

router.post('/checkout', verifyJwt, requireRole(ROLES.CUSTOMER), validate(checkoutSchema), checkout);
router.get('/mine', verifyJwt, requireRole(ROLES.CUSTOMER), customerOrders);
router.get('/:id', verifyJwt, getOrder);
router.patch('/:id/status', verifyJwt, validate(statusSchema), updateOrderStatus);

export default router;