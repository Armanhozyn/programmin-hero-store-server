import { Router } from 'express';
import { verifyJwt, requireRole } from '../middleware/auth.js';
import { ROLES } from '../constants.js';

const router = Router();

router.get('/ping', verifyJwt, requireRole(ROLES.ADMIN), (req, res) => {
  res.json({ ok: true, admin: req.user.email });
});

export default router;