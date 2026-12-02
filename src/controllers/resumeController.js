const pdfService = require('../services/pdfService');
const resumeService = require('../services/resumeService');
const AppError = require('../utils/appError');
const { sendSuccess } = require('../utils/responseFormatter');
const { parsePositiveIntegerId, parsePagination } = require('../utils/validators');

/**
 * POST /api/resumes/upload
 * Validates, extracts text from, and stores an uploaded PDF resume.
 */
async function uploadResume(req, res) {
  if (!req.file) {
    throw new AppError(
      'No PDF resume file provided. Send a multipart/form-data request with field name "resume".',
      400,
      'FILE_REQUIRED'
    );
  }

  const extracted = await pdfService.extractTextFromPdf(req.file.buffer);

  const savedResume = resumeService.createResume({
    originalFilename: req.file.originalname,
    mimeType: req.file.mimetype,
    fileSizeBytes: req.file.size,
    pageCount: extracted.pageCount,
    extractedText: extracted.text,
  });

  return sendSuccess(
    res,
    201,
    'Resume uploaded and processed successfully.',
    savedResume
  );
}

/**
 * GET /api/resumes
 * Lists uploaded resumes with pagination.
 */
function getResumes(req, res) {
  const pagination = parsePagination(req.query);
  const result = resumeService.listResumes(pagination);

  return sendSuccess(res, 200, 'Resumes retrieved successfully.', result.items, {
    total: result.total,
    limit: result.limit,
    offset: result.offset,
  });
}

/**
 * GET /api/resumes/:id
 * Retrieves a single uploaded resume including extracted text.
 */
function getResume(req, res) {
  const id = parsePositiveIntegerId(req.params.id, 'resumeId');
  const resume = resumeService.getResumeById(id, true);

  return sendSuccess(res, 200, 'Resume retrieved successfully.', resume);
}

/**
 * DELETE /api/resumes/:id
 * Deletes an uploaded resume and its associated analysis history.
 */
function removeResume(req, res) {
  const id = parsePositiveIntegerId(req.params.id, 'resumeId');
  const deleted = resumeService.deleteResume(id);

  return sendSuccess(res, 200, 'Resume deleted successfully.', deleted);
}

module.exports = {
  uploadResume,
  getResumes,
  getResume,
  removeResume,
};
