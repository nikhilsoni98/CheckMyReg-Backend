import { ZodError } from 'zod';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    code: 'NOT_FOUND',
    message: 'API endpoint not found.',
  });
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: err.issues[0]?.message || 'Invalid request data.',
      details: err.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      code: 'DUPLICATE_KEY',
      message: 'A record with this unique identifier already exists.',
    });
  }

  if (err.name === 'ValidationError') {
    return res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: err.message || 'Database validation error.',
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      code: 'INVALID_ID',
      message: 'Invalid record identifier format.',
    });
  }

  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';

  if (statusCode >= 500) {
    logger.error('Unhandled server error', {
      path: req.originalUrl,
      method: req.method,
      statusCode,
      message: err.message,
    });
  }

  const publicMessage =
    statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'An internal server error occurred.'
      : err.message || 'An unexpected error occurred.';

  return res.status(statusCode).json({
    code,
    message: publicMessage,
    ...(err.details ? { details: err.details } : {}),
  });
}
