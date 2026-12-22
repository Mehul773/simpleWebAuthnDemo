/**
 * Safe frontend step logger.
 *
 * Never log passwords, session cookies, or raw secrets to the browser console.
 */
export const logger = {
  info(scope, message, meta) {
    if (meta !== undefined) {
      console.log(`[${scope}] ${message}`, meta);
    } else {
      console.log(`[${scope}] ${message}`);
    }
  },
  warn(scope, message, meta) {
    if (meta !== undefined) {
      console.warn(`[${scope}] ${message}`, meta);
    } else {
      console.warn(`[${scope}] ${message}`);
    }
  },
  error(scope, message, meta) {
    if (meta !== undefined) {
      console.error(`[${scope}] ${message}`, meta);
    } else {
      console.error(`[${scope}] ${message}`);
    }
  },
};
