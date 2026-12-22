import { Session } from '../models/Session.js';
import { env } from '../config/env.js';
import { hashSessionToken, getCookieOptions } from '../utils/session.js';
import { logger } from '../utils/logger.js';

/**
 * Protects routes that require an authenticated user.
 *
 * Notice how this avoids WebAuthn prompts on every request:
 * Once login succeeds (password OR passkey), the browser automatically sends
 * the HTTP-only session cookie, and this middleware validates it silently.
 */
export async function requireAuth(req, res, next) {
  try {
    const rawToken = req.cookies?.[env.COOKIE_NAME];

    if (!rawToken) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const tokenHash = hashSessionToken(rawToken);
    const session = await Session.findOne({ tokenHash }).populate('userId', 'name email createdAt');

    if (!session || !session.userId) {
      res.clearCookie(env.COOKIE_NAME, getCookieOptions());
      logger.warn('Session', 'Rejected request with unknown session cookie');
      return res.status(401).json({ error: 'Session is invalid. Please log in again.' });
    }

    // Check expiration explicitly (MongoDB's background TTL sweep runs every ~60s)
    if (session.expiresAt.getTime() <= Date.now()) {
      await Session.deleteOne({ _id: session._id });
      res.clearCookie(env.COOKIE_NAME, getCookieOptions());
      logger.info('Session', 'Rejected expired session', {
        userId: String(session.userId._id),
      });
      return res.status(401).json({ error: 'Session has expired. Please log in again.' });
    }

    req.session = session;
    req.user = session.userId;
    return next();
  } catch (error) {
    return next(error);
  }
}
