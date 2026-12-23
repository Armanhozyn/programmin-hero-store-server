import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { verifyJwt } from '../middleware/auth.js';
import { registerSchema, loginSchema, googleSchema } from '../validators/auth.validators.js';
import { register, login, googleLogin, me, logout } from '../controllers/auth.controller.js';

const router = Router();

router.post('/register', validate(registerSchema), register);
router.post('/login', validate(loginSchema), login);
router.post('/google', validate(googleSchema), googleLogin);
router.get('/me', verifyJwt, me);
router.post('/logout', logout);

export default router;