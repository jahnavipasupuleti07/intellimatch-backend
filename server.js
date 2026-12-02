const config = require('./src/config/env');
const { initDatabase, closeDb } = require('./src/database/db');
const app = require('./src/app');

// Initialize SQLite database and schema before accepting requests
initDatabase(config.dbPath);

const server = app.listen(config.port, () => {
  console.log(`IntelliMatch backend server running on http://localhost:${config.port}`);
  console.log(`Environment: ${config.nodeEnv} | Gemini Model: ${config.geminiModel}`);
});

function gracefulShutdown(signal) {
  console.log(`\nReceived ${signal}. Closing server and SQLite connection...`);
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
