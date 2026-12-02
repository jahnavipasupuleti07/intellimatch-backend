const path = require('node:path');
const dotenv = require('dotenv');

// Load environment variables from .env in non-test environments (or if present)
dotenv.config({ quiet: true });

/**
 * Parses a positive integer from an environment variable with a safe fallback.
 * @param {string | undefined} rawValue
 * @param {number} defaultValue
 * @returns {number}
 */
function parsePositiveInt(rawValue, defaultValue) {
  const parsed = Number.parseInt(rawValue, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    return defaultValue;
  }
  return parsed;
}

const maxFileSizeMb = parsePositiveInt(process.env.MAX_FILE_SIZE_MB, 5);

const config = {
  port: parsePositiveInt(process.env.PORT, 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-flash-latest').trim(),
  dbPath: process.env.DB_PATH
    ? process.env.DB_PATH === ':memory:'
      ? ':memory:'
      : path.resolve(process.cwd(), process.env.DB_PATH)
    : path.resolve(process.cwd(), 'data', 'intellimatch.db'),
  maxFileSizeMb,
  maxFileSizeBytes: maxFileSizeMb * 1024 * 1024,
  maxResumeTextLength: 100000,
  maxJobDescriptionLength: 25000,
  minJobDescriptionLength: 30,
};

module.exports = config;
