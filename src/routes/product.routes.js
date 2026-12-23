import { Router } from 'express';
import { verifyJwt, requireRole } from '../middleware/auth.js';
import { validate, validateQuery } from '../middleware/validate.js';
import {
  createProductSchema,
  updateProductSchema,
  listQuerySchema,
} from '../validators/product.validators.js';
import {
  listProducts,
  listCategories,
  myProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
} from '../controllers/product.controller.js';
import { ROLES } from '../constants.js';

const router = Router();
const sellerOrAdmin = [verifyJwt, requireRole(ROLES.SELLER, ROLES.ADMIN)];

router.get('/', validateQuery(listQuerySchema), listProducts);
router.get('/categories', listCategories);
router.get('/mine', ...sellerOrAdmin, myProducts);
router.get('/:id', getProduct);

router.post('/', ...sellerOrAdmin, validate(createProductSchema), createProduct);
router.patch('/:id', ...sellerOrAdmin, validate(updateProductSchema), updateProduct);
router.delete('/:id', ...sellerOrAdmin, deleteProduct);

export default router;