import dotenv from 'dotenv';
import Joi from 'joi';

dotenv.config();

const envSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().integer().positive().default(4000),
  MONGODB_URI: Joi.string().uri().default('mongodb://127.0.0.1:27017/simple_webauthn_demo'),
  COOKIE_NAME: Joi.string().min(1).default('sid'),
  SESSION_TTL_MINUTES: Joi.number().integer().positive().default(60),
  // WebAuthn Relying Party settings
  RP_NAME: Joi.string().min(1).default('SimpleWebAuthn Learning Demo'),
  RP_ID: Joi.string().min(1).default('localhost'),
  ORIGIN: Joi.string().uri().default('http://localhost:5173'),
  CHALLENGE_TTL_MINUTES: Joi.number().integer().positive().default(5),
}).unknown(true);

const { value, error } = envSchema.validate(process.env, { abortEarly: false });

if (error) {
  throw new Error(`Invalid environment configuration: ${error.message}`);
}

export const env = {
  ...value,
  IS_PROD: value.NODE_ENV === 'production',
  SESSION_TTL_MS: value.SESSION_TTL_MINUTES * 60 * 1000,
  CHALLENGE_TTL_MS: value.CHALLENGE_TTL_MINUTES * 60 * 1000,
};
