import express from 'express';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import authRoutes from './routes/authRoutes.js';
import passkeyRoutes from './routes/passkeyRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  // Log incoming HTTP method, URL, status code, response size, and latency
  app.use(morgan(':method :url :status :res[content-length] - :response-time ms'));

  // Parse JSON bodies and HTTP-only cookies
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Basic health check for verifying server startup
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Email/password authentication and session routes
  app.use('/api/auth', authRoutes);

  // Passkey registration & management routes
  app.use('/api/passkeys', passkeyRoutes);

  // Unknown API routes (Express 5 uses '/api' instead of '/api/*')
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Centralized error handling
  app.use(errorHandler);

  return app;
}
