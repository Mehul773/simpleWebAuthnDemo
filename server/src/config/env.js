import dotenv from 'dotenv';

dotenv.config();

const parsedPort = Number(process.env.PORT || 4000);
const parsedSessionTtlMinutes = Number(process.env.SESSION_TTL_MINUTES || 60);

if (Number.isNaN(parsedPort) || parsedPort <= 0) {
  throw new Error('PORT must be a positive number');
}

if (Number.isNaN(parsedSessionTtlMinutes) || parsedSessionTtlMinutes <= 0) {
  throw new Error('SESSION_TTL_MINUTES must be a positive number');
}

const nodeEnv = process.env.NODE_ENV || 'development';

export const env = {
  NODE_ENV: nodeEnv,
  IS_PROD: nodeEnv === 'production',
  PORT: parsedPort,
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/simple_webauthn_demo',
  COOKIE_NAME: process.env.COOKIE_NAME || 'sid',
  SESSION_TTL_MINUTES: parsedSessionTtlMinutes,
  SESSION_TTL_MS: parsedSessionTtlMinutes * 60 * 1000,
  // WebAuthn Relying Party config (consumed starting in Phase 3)
  RP_NAME: process.env.RP_NAME || 'SimpleWebAuthn Learning Demo',
  RP_ID: process.env.RP_ID || 'localhost',
  ORIGIN: process.env.ORIGIN || 'http://localhost:5173',
};
