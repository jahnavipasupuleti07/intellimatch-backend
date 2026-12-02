const { getDb } = require('../database/db');
const AppError = require('../utils/appError');

/**
 * Formats a raw database row from the analyses table into an API-friendly object.
 * @param {Record<string, any>} row
 * @param {boolean} [includeJobDescription=true]
 */
function formatAnalysisRow(row, includeJobDescription = true) {
  let parsedResult = null;
  try {
    parsedResult = JSON.parse(row.result_json);
  } catch {
    parsedResult = null;
  }

  const formatted = {
    id: row.id,
    resumeId: row.resume_id,
    resumeFilename: row.resume_filename || null,
    analysisType: row.analysis_type,
    jobTitle: row.job_title,
    matchPercentage: row.match_percentage,
    modelUsed: row.model_used,
    result: parsedResult,
    createdAt: row.created_at,
  };

  if (includeJobDescription) {
    formatted.jobDescription = row.job_description;
  }

  return formatted;
}

/**
 * Saves an AI analysis result to SQLite.
 */
function createAnalysis({
  resumeId = null,
  analysisType,
  jobTitle = null,
  jobDescription = null,
  matchPercentage = null,
  modelUsed,
  result,
}) {
  const db = getDb();

  const stmt = db.prepare(`
    INSERT INTO analyses (
      resume_id,
      analysis_type,
      job_title,
      job_description,
      match_percentage,
      model_used,
      result_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const info = stmt.run(
    resumeId,
    analysisType,
    jobTitle,
    jobDescription,
    matchPercentage,
    modelUsed,
    JSON.stringify(result)
  );

  return getAnalysisById(Number(info.lastInsertRowid));
}

/**
 * Retrieves a single analysis record by ID. Throws 404 if not found.
 * @param {number} id
 */
function getAnalysisById(id) {
  const db = getDb();
  const row = db
    .prepare(`
      SELECT a.*, r.original_filename AS resume_filename
      FROM analyses a
      LEFT JOIN resumes r ON a.resume_id = r.id
      WHERE a.id = ?
    `)
    .get(id);

  if (!row) {
    throw new AppError(`Analysis with ID ${id} was not found.`, 404, 'ANALYSIS_NOT_FOUND');
  }

  return formatAnalysisRow(row, true);
}

/**
 * Retrieves paginated analysis history with optional filtering by resumeId and analysisType.
 * @param {{ resumeId?: number | null, analysisType?: string | null, limit: number, offset: number }} filters
 */
function listAnalyses({ resumeId = null, analysisType = null, limit = 20, offset = 0 }) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (resumeId !== null && resumeId !== undefined) {
    conditions.push('a.resume_id = ?');
    params.push(resumeId);
  }

  if (analysisType) {
    conditions.push('a.analysis_type = ?');
    params.push(analysisType);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(`
      SELECT a.*, r.original_filename AS resume_filename
      FROM analyses a
      LEFT JOIN resumes r ON a.resume_id = r.id
      ${whereClause}
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset);

  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM analyses a ${whereClause}`)
    .get(...params);

  return {
    items: rows.map((row) => formatAnalysisRow(row, false)),
    total: countRow.total,
    limit,
    offset,
  };
}

/**
 * Deletes an analysis record by ID. Throws 404 if not found.
 * @param {number} id
 */
function deleteAnalysis(id) {
  const db = getDb();
  const existing = db
    .prepare('SELECT id, analysis_type FROM analyses WHERE id = ?')
    .get(id);

  if (!existing) {
    throw new AppError(`Analysis with ID ${id} was not found.`, 404, 'ANALYSIS_NOT_FOUND');
  }

  db.prepare('DELETE FROM analyses WHERE id = ?').run(id);
  return {
    deletedId: existing.id,
    analysisType: existing.analysis_type,
  };
}

module.exports = {
  createAnalysis,
  getAnalysisById,
  listAnalyses,
  deleteAnalysis,
};
