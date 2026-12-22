import axios from 'axios';
import { logger } from '../utils/logger.js';

/**
 * Shared Axios instance for talking to our Express backend via Vite's /api proxy.
 *
 * withCredentials: true tells the browser to send and accept HTTP-only
 * session cookies automatically on every request.
 */
const http = axios.create({
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Request helper wrapping Axios with consistent safe logging and error shaping.
 * Keeps passwords and sensitive payloads out of browser console logs.
 */
export async function apiRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();

  logger.info('API', `${method} ${path}`);

  try {
    const response = await http.request({
      url: path,
      method,
      data: options.body,
      headers: options.headers,
    });
    return response.data ?? {};
  } catch (err) {
    const status = err.response?.status;
    const message =
      err.response?.data?.error ||
      err.message ||
      (status ? `Request failed with status ${status}` : 'Network request failed');

    const error = new Error(message);
    error.status = status;

    logger.warn('API', `${method} ${path} -> ${status ?? 'ERR'}`, { error: message });
    throw error;
  }
}
