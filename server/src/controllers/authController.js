import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { createSession, destroySession } from '../utils/session.js';
import { logger, maskEmail } from '../utils/logger.js';

const BCRYPT_ROUNDS = 10;

function serializeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

/**
 * POST /api/auth/register
 * Request body is already validated & normalized by Joi (registerSchema).
 */
export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      logger.warn('Auth', 'Registration blocked: email already registered', {
        email: maskEmail(email),
      });
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await User.create({ name, email, passwordHash });

    const sessionExpiresAt = await createSession(res, user._id);

    logger.info('Auth', 'User registered', {
      userId: String(user._id),
      email: maskEmail(user.email),
    });

    return res.status(201).json({
      user: serializeUser(user),
      sessionExpiresAt: sessionExpiresAt.toISOString(),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/login
 * Request body is already validated & normalized by Joi (loginSchema).
 */
export async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    // Explicitly include passwordHash because the schema sets select: false
    const user = await User.findOne({ email }).select('+passwordHash');

    if (!user) {
      logger.warn('Auth', 'Login failed: unknown email', {
        email: maskEmail(email),
      });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      logger.warn('Auth', 'Login failed: invalid password', {
        userId: String(user._id),
        email: maskEmail(email),
      });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const sessionExpiresAt = await createSession(res, user._id);

    logger.info('Auth', 'User logged in with email/password', {
      userId: String(user._id),
      email: maskEmail(user.email),
    });

    return res.json({
      user: serializeUser(user),
      sessionExpiresAt: sessionExpiresAt.toISOString(),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/logout
 * Deletes the current session from MongoDB and clears the HTTP-only cookie.
 */
export async function logout(req, res, next) {
  try {
    await destroySession(req, res);
    return res.json({ message: 'Logged out successfully.' });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/auth/me
 * Protected endpoint returning the logged-in user and session expiration time.
 */
export function me(req, res) {
  return res.json({
    user: serializeUser(req.user),
    sessionExpiresAt: req.session.expiresAt.toISOString(),
  });
}
