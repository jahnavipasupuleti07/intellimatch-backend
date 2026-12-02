const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config/env');
const apiRoutes = require('./routes');
const { sendSuccess } = require('./utils/responseFormatter');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

// Security headers & CORS
app.use(helmet());
app.use(cors());

// Request logging (disabled during automated tests for clean test output)
if (config.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

// Parse JSON request bodies
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Root API metadata route
app.get('/', (req, res) => {
  return sendSuccess(res, 200, 'Welcome to IntelliMatch Backend API.', {
    name: 'IntelliMatch',
    version: '1.0.0',
    healthCheck: '/api/health',
    endpoints: {
      resumes: '/api/resumes',
      analyses: '/api/analyses',
    },
  });
});

// Mount versionless REST API routes under /api
app.use('/api', apiRoutes);

// 404 & centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
