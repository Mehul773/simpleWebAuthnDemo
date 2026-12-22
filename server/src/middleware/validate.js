import { logger } from '../utils/logger.js';

/**
 * Reusable Joi validation middleware.
 * Validates and normalizes (trim, lowercase, defaults) req[source].
 */
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const { value, error } = schema.validate(req[source] || {}, {
      abortEarly: true,
      stripUnknown: true,
    });

    if (error) {
      const message = error.details[0]?.message || 'Invalid request input.';
      logger.warn('Validation', 'Request validation failed', {
        method: req.method,
        path: req.originalUrl,
        reason: message,
      });
      return res.status(400).json({ error: message });
    }

    req[source] = value;
    return next();
  };
}
