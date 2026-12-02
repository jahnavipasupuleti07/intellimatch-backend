const { getDb } = require('../database/db');
const AppError = require('../utils/appError');

/**
 * Formats a raw database row from the resumes table into an API response object.
 * @param {Record<string, any>} row
 * @param {boolean} [includeFullText=false]
 */
function formatResumeRow(row, includeFullText = false) {
  const base = {
    id: row.id,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    fileSizeBytes: row.file_size_bytes,
    pageCount: row.page_count,
    characterCount: row.character_count,
    textPreview: row.extracted_text.slice(0, 300),
    createdAt: row.created_at,
  };

  if (includeFullText) {
    base.extractedText = row.extracted_text;
  }

  return base;
}

/**
 * Persists a newly uploaded and parsed resume in SQLite.
 */
function createResume({ originalFilename, mimeType, fileSizeBytes, pageCount, extractedText }) {
  const db = getDb();
  const characterCount = extractedText.length;

  const stmt = db.prepare(`
    INSERT INTO resumes (
      original_filename,
      mime_type,
      file_size_bytes,
      page_count,
      extracted_text,
      character_count
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  const info = stmt.run(
    originalFilename,
    mimeType,
    fileSizeBytes,
    pageCount,
    extractedText,
    characterCount
  );

  return getResumeById(Number(info.lastInsertRowid));
}

/**
 * Fetches a single resume record by ID. Throws 404 if not found.
 * @param {number} id
 * @param {boolean} [includeFullText=true]
 */
function getResumeById(id, includeFullText = true) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM resumes WHERE id = ?').get(id);

  if (!row) {
    throw new AppError(`Resume with ID ${id} was not found.`, 404, 'RESUME_NOT_FOUND');
  }

  return formatResumeRow(row, includeFullText);
}

/**
 * Lists uploaded resumes ordered from newest to oldest.
 * @param {{ limit: number, offset: number }} options
 */
function listResumes({ limit, offset }) {
  const db = getDb();
  const rows = db
    .prepare(
      'SELECT * FROM resumes ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?'
    )
    .all(limit, offset);

  const countRow = db.prepare('SELECT COUNT(*) AS total FROM resumes').get();

  return {
    items: rows.map((row) => formatResumeRow(row, false)),
    total: countRow.total,
    limit,
    offset,
  };
}

/**
 * Deletes a resume record by ID (and cascades to related analyses).
 * @param {number} id
 */
function deleteResume(id) {
  const db = getDb();
  const existing = db.prepare('SELECT id, original_filename FROM resumes WHERE id = ?').get(id);

  if (!existing) {
    throw new AppError(`Resume with ID ${id} was not found.`, 404, 'RESUME_NOT_FOUND');
  }

  db.prepare('DELETE FROM resumes WHERE id = ?').run(id);
  return {
    deletedId: existing.id,
    originalFilename: existing.original_filename,
  };
}

module.exports = {
  createResume,
  getResumeById,
  listResumes,
  deleteResume,
};
