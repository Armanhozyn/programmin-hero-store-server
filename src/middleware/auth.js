import db from '../lib/prisma.js';
import { COOKIE_NAME, verifyToken } from '../utils/jwt.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { toSafeUser } from '../utils/safeUser.js';

const User = db.orm.public.User;

export const verifyJwt = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;
  const token =
    req.cookies?.[COOKIE_NAME] ||
    (header && header.startsWith('Bearer ') ? header.slice(7) : null);

  if (!token) throw new HttpError(401, 'Not authenticated');

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }

  const user = await User.first({ id: Number(payload.sub) });
  if (!user) throw new HttpError(401, 'User no longer exists');
  if (user.isBlocked) throw new HttpError(403, 'Your account has been blocked');

  req.user = toSafeUser(user);
  next();
});

export const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!req.user) return next(new HttpError(401, 'Not authenticated'));
    if (!roles.includes(req.user.role)) {
      return next(new HttpError(403, 'You do not have permission to do this'));
    }
    next();
  };