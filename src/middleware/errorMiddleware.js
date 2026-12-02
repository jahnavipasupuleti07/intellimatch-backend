const config = require('../config/env');
const AppError = require('../utils/appError');
const { sendError } = require('../utils/responseFormatter');

/**
 * Handles requests to undefined routes.
 */
function notFoundHandler(req, res, next) {
  next(
    new AppError(
      `Route ${req.method} ${req.originalUrl} was not found.`,
      404,
      'ROUTE_NOT_FOUND'
    )
  );
}

/**
 * Centralized Express error-handling middleware.
 */
function errorHandler(err, req, res, _next) {
  if (err && err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'INVALID_JSON', 'Request body contains malformed JSON.');
  }

  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (config.nodeEnv !== 'test') {
    console.error('[Unhandled Error]', err);
  }

  return sendError(
    res,
    500,
    'INTERNAL_SERVER_ERROR',
    'An unexpected server error occurred.'
  );
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
