import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

/**
 * Opens the MongoDB connection using Mongoose.
 * Logs only the database host/name (never credentials if a URI includes them).
 */
export async function connectDB() {
  try {
    const conn = await mongoose.connect(env.MONGODB_URI);
    logger.info('DB', 'Connected to MongoDB', {
      host: conn.connection.host,
      database: conn.connection.name,
    });
  } catch (error) {
    logger.error('DB', 'Failed to connect to MongoDB', {
      message: error.message,
    });
    throw error;
  }
}
