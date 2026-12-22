import crypto from 'node:crypto';
import { Session } from '../models/Session.js';
import { env } from '../config/env.js';
import { logger } from './logger.js';

/**
 * Generates a 256-bit cryptographically random opaque session token.
 * Only sent to the browser inside an HTTP-only cookie.
 */
export function generateSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Hashes the session token with SHA-256 before storing/looking it up in MongoDB.
 * Even if someone dumped the Sessions collection, they could not forge cookies.
 */
export function hashSessionToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function getCookieOptions(maxAgeMs) {
  return {
    httpOnly: true, // Prevents JavaScript (document.cookie) from reading the cookie
    sameSite: 'lax', // Mitigates CSRF while allowing normal top-level navigation
    secure: env.IS_PROD, // HTTPS-only in production; localhost HTTP works in dev
    path: '/',
    ...(typeof maxAgeMs === 'number' ? { maxAge: maxAgeMs } : {}),
  };
}

/**
 * Creates a server-side session document and attaches the HTTP-only cookie.
 */
export async function createSession(res, userId) {
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_MS);

  await Session.create({
    tokenHash,
    userId,
    expiresAt,
  });

  res.cookie(env.COOKIE_NAME, rawToken, getCookieOptions(env.SESSION_TTL_MS));

  logger.info('Session', 'Created session and set HTTP-only cookie', {
    userId: String(userId),
    expiresAt: expiresAt.toISOString(),
    ttlMinutes: env.SESSION_TTL_MINUTES,
  });

  return expiresAt;
}

/**
 * Deletes the session from MongoDB (if present) and clears the browser cookie.
 */
export async function destroySession(req, res) {
  const rawToken = req.cookies?.[env.COOKIE_NAME];

  if (rawToken) {
    const tokenHash = hashSessionToken(rawToken);
    const deleted = await Session.findOneAndDelete({ tokenHash });
    logger.info('Session', 'Destroyed session', {
      foundInDb: Boolean(deleted),
      userId: deleted ? String(deleted.userId) : undefined,
    });
  }

  res.clearCookie(env.COOKIE_NAME, getCookieOptions());
}
