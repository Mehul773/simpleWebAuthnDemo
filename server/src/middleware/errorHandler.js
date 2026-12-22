import { logger } from '../utils/logger.js';

/**
 * Centralized Express error handler.
 * Logs enough context to diagnose issues without leaking sensitive data or
 * stack traces in client responses.
 */
export function errorHandler(err, req, res, _next) {
  // MongoDB duplicate key error (e.g., duplicate email)
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    logger.warn('Error', 'Duplicate key conflict', {
      method: req.method,
      path: req.originalUrl,
      field,
    });
    return res.status(409).json({
      error: `An account with that ${field} already exists.`,
    });
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const firstMessage = Object.values(err.errors || {})[0]?.message || 'Invalid input';
    logger.warn('Error', 'Validation failed', {
      method: req.method,
      path: req.originalUrl,
      reason: firstMessage,
    });
    return res.status(400).json({ error: firstMessage });
  }

  const status = err.statusCode || err.status || 500;
  logger.error('Error', 'Unhandled request error', {
    method: req.method,
    path: req.originalUrl,
    status,
    name: err.name,
    message: err.message,
  });

  return res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err.message,
  });
}
