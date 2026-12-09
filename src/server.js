import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { ensureSingleAdmin } from './services/authService.js';
import { getPortalSettings } from './services/settingsService.js';
import { logger } from './utils/logger.js';

async function bootstrap() {
  try {
    await connectDatabase(env.MONGODB_URI);
    await ensureSingleAdmin();
    await getPortalSettings();

    const app = createApp();
    const server = app.listen(env.PORT, '0.0.0.0', () => {
      logger.info(`Server running on 0.0.0.0:${env.PORT} (${env.NODE_ENV})`);
    });

    const shutdown = async (signal) => {
      logger.info(`Received ${signal}, shutting down gracefully`);
      server.close(async () => {
        await mongoose.connection.close();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    logger.error('Failed to start server', { message: err.message });
    process.exit(1);
  }
}

bootstrap();
