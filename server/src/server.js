import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';

async function start() {
  await connectDB();

  const app = createApp();

  app.listen(env.PORT, () => {
    logger.info('Server', `Listening on http://localhost:${env.PORT}`, {
      env: env.NODE_ENV,
      rpId: env.RP_ID,
      origin: env.ORIGIN,
      secureCookies: env.IS_PROD,
      sessionTtlMinutes: env.SESSION_TTL_MINUTES,
    });
  });
}

start().catch((error) => {
  logger.error('Server', 'Startup aborted', { message: error.message });
  process.exit(1);
});
