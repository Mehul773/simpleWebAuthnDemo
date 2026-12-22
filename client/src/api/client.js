import { logger } from '../utils/logger.js';

/**
 * Shared fetch wrapper for talking to our Express backend via Vite's /api proxy.
 *
 * credentials: 'include' tells the browser to send and accept HTTP-only
 * session cookies automatically on every request.
 */
export async function apiRequest(path, options = {}) {
  const method = options.method || 'GET';
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  };

  logger.info('API', `${method} ${path}`);

  const response = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: 'include',
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message = data.error || `Request failed with status ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    logger.warn('API', `${method} ${path} -> ${response.status}`, { error: message });
    throw error;
  }

  return data;
}
