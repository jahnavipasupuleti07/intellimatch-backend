const { getDb } = require('../database/db');
const config = require('../config/env');
const geminiService = require('../services/geminiService');
const { sendSuccess } = require('../utils/responseFormatter');

/**
 * GET /api/health
 * Returns API health, SQLite status, and AI readiness (without exposing secrets).
 */
function getHealth(req, res) {
  const db = getDb();
  const dbCheck = db.prepare('SELECT 1 AS ok').get();

  return sendSuccess(res, 200, 'IntelliMatch API is healthy.', {
    status: 'ok',
    environment: config.nodeEnv,
    database: dbCheck && dbCheck.ok === 1 ? 'connected' : 'unavailable',
    geminiConfigured: geminiService.isGeminiConfigured(),
    geminiModel: config.geminiModel,
    uptimeSeconds: Math.floor(process.uptime()),
  });
}

module.exports = {
  getHealth,
};
