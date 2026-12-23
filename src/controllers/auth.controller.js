import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import db from '../lib/prisma.js';
import env from '../config/env.js';
import { ROLES } from '../constants.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { toSafeUser } from '../utils/safeUser.js';
import { signToken, setAuthCookie, clearAuthCookie } from '../utils/jwt.js';

const User = db.orm.public.User;
const googleClient = new OAuth2Client();

function startSession(res, user, status = 200) {
  setAuthCookie(res, signToken(user.id));
  return res.status(status).json({ user: toSafeUser(user) });
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  const existing = await User.first({ email });
  if (existing) throw new HttpError(409, 'An account with this email already exists');

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await User.create({
    name,
    email,
    passwordHash,
    googleId: null,
    role: ROLES.CUSTOMER,
    isBlocked: false,
  });

  return startSession(res, user, 201);
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.first({ email });
  const ok = user?.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !ok) throw new HttpError(401, 'Invalid email or password');

  if (user.isBlocked) throw new HttpError(403, 'Your account has been blocked');

  return startSession(res, user);
});

export const googleLogin = asyncHandler(async (req, res) => {
  if (!env.GOOGLE_CLIENT_ID) throw new HttpError(500, 'Google login is not configured');

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: req.body.credential,
      audience: env.GOOGLE_CLIENT_ID,
    });
    payload = ticket.getPayload();
  } catch {
    throw new HttpError(401, 'Invalid Google token');
  }

  if (!payload?.email || !payload.email_verified) {
    throw new HttpError(401, 'Google account email is not verified');
  }

  const email = payload.email.toLowerCase();
  let user = await User.first({ googleId: payload.sub });

  if (!user) {
    const byEmail = await User.first({ email });
    if (byEmail) {
      user = await User.where({ id: byEmail.id }).updateFirst({ googleId: payload.sub });
    } else {
      user = await User.create({
        name: payload.name || email.split('@')[0],
        email,
        passwordHash: null,
        googleId: payload.sub,
        role: ROLES.CUSTOMER,
        isBlocked: false,
      });
    }
  }

  if (user.isBlocked) throw new HttpError(403, 'Your account has been blocked');

  return startSession(res, user);
});

export const me = (req, res) => {
  res.json({ user: req.user });
};

export const logout = (req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Logged out' });
};