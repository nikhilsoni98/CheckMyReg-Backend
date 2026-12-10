import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import { env, isLocalhostOrigin } from './config/env.js';
import { verifyOriginForMutations } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/appError.js';

import healthRoutes from './routes/healthRoutes.js';
import authRoutes from './routes/authRoutes.js';
import recordRoutes from './routes/recordRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import publicRoutes from './routes/publicRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      hsts: env.COOKIE_SECURE ? undefined : false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'", ...env.ALLOWED_ORIGINS],
          fontSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOriginSet = new Set(env.ALLOWED_ORIGINS);
  const corsOptions = {
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, '');
      if (
        allowedOriginSet.has(normalized) ||
        (!env.isProd && isLocalhostOrigin(normalized))
      ) {
        return callback(null, true);
      }
      return callback(
        new AppError('Origin not allowed by CORS policy.', 403, 'CORS_NOT_ALLOWED')
      );
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Requested-With'],
  };

  app.use(cors(corsOptions));
  app.options('*', cors(corsOptions));

  if (env.NODE_ENV !== 'test') {
    app.use(morgan(env.isProd ? 'combined' : 'dev'));
  }

  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());
  app.use(verifyOriginForMutations);

  // API routes
  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/admin/records', recordRoutes);
  app.use('/api/admin/settings', settingsRoutes);
  app.use('/api/public', publicRoutes);

  // Serve built client static bundle when co-located in production; otherwise expose API root status
  const clientDistDir = path.resolve(__dirname, '../../client/dist');
  if (env.isProd && fs.existsSync(path.join(clientDistDir, 'index.html'))) {
    app.use(express.static(clientDistDir, { index: false }));

    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        service: 'checkmyreg-backend',
        status: 'running',
        health: '/api/health',
      });
    });
  }

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
