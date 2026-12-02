const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const config = require('../config/env');

let dbInstance = null;

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS resumes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    original_filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    page_count INTEGER NOT NULL DEFAULT 1,
    extracted_text TEXT NOT NULL,
    character_count INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS analyses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    resume_id INTEGER REFERENCES resumes(id) ON DELETE CASCADE,
    analysis_type TEXT NOT NULL CHECK (
      analysis_type IN (
        'resume_analysis',
        'job_match',
        'skill_gap',
        'resume_improvement',
        'interview_prep'
      )
    ),
    job_title TEXT,
    job_description TEXT,
    match_percentage INTEGER,
    model_used TEXT NOT NULL,
    result_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_analyses_resume_id ON analyses(resume_id);
  CREATE INDEX IF NOT EXISTS idx_analyses_type ON analyses(analysis_type);
  CREATE INDEX IF NOT EXISTS idx_analyses_created_at ON analyses(created_at DESC);
`;

/**
 * Initializes the SQLite database connection and creates tables if they do not exist.
 * @param {string} [customDbPath] - Optional override path (e.g., ':memory:' for tests).
 * @returns {import('better-sqlite3').Database}
 */
function initDatabase(customDbPath = config.dbPath) {
  if (dbInstance) {
    return dbInstance;
  }

  if (customDbPath !== ':memory:') {
    const dir = path.dirname(customDbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new Database(customDbPath);
  db.pragma('foreign_keys = ON');
  if (customDbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.exec(SCHEMA_SQL);

  dbInstance = db;
  return dbInstance;
}

/**
 * Returns the active SQLite database instance, initializing it if needed.
 * @returns {import('better-sqlite3').Database}
 */
function getDb() {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

/**
 * Closes the active SQLite database connection cleanly.
 */
function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  initDatabase,
  getDb,
  closeDb,
};
