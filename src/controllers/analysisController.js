const config = require('../config/env');
const geminiService = require('../services/geminiService');
const resumeService = require('../services/resumeService');
const analysisService = require('../services/analysisService');
const AppError = require('../utils/appError');
const { sendSuccess } = require('../utils/responseFormatter');
const {
  parsePositiveIntegerId,
  validateTextField,
  validateJobDescription,
  parsePagination,
  parseAnalysisType,
  parseQuestionCount,
} = require('../utils/validators');

/**
 * Resolves resume text from either an uploaded resumeId in SQLite or raw resumeText.
 * @param {Record<string, unknown>} body
 * @returns {{ resumeId: number | null, resumeText: string }}
 */
function resolveResumeContext(body = {}) {
  if (body.resumeId !== undefined && body.resumeId !== null && body.resumeId !== '') {
    const resumeId = parsePositiveIntegerId(body.resumeId, 'resumeId');
    const resume = resumeService.getResumeById(resumeId, true);
    return {
      resumeId: resume.id,
      resumeText: resume.extractedText,
    };
  }

  if (body.resumeText !== undefined && body.resumeText !== null) {
    const resumeText = validateTextField(body.resumeText, {
      fieldName: 'resumeText',
      required: true,
      minLength: 30,
      maxLength: config.maxResumeTextLength,
    });
    return {
      resumeId: null,
      resumeText,
    };
  }

  throw new AppError(
    'Either resumeId or resumeText must be provided.',
    400,
    'VALIDATION_ERROR'
  );
}

/**
 * Validates an optional jobTitle field.
 * @param {unknown} rawJobTitle
 * @returns {string | null}
 */
function parseOptionalJobTitle(rawJobTitle) {
  return validateTextField(rawJobTitle, {
    fieldName: 'jobTitle',
    required: false,
    minLength: 2,
    maxLength: 200,
  });
}

/**
 * POST /api/analyses/resume
 * Analyzes resume content (skills, education, experience, summary, and improvements).
 */
async function analyzeResumeHandler(req, res) {
  const { resumeId, resumeText } = resolveResumeContext(req.body);
  const { modelUsed, result } = await geminiService.analyzeResume(resumeText);

  const saved = analysisService.createAnalysis({
    resumeId,
    analysisType: 'resume_analysis',
    modelUsed,
    result,
  });

  return sendSuccess(res, 201, 'Resume analysis completed successfully.', saved);
}

/**
 * POST /api/analyses/match
 * Compares resume against a job description and calculates match percentage.
 */
async function matchJobHandler(req, res) {
  const { resumeId, resumeText } = resolveResumeContext(req.body);
  const jobTitle = parseOptionalJobTitle(req.body?.jobTitle);
  const jobDescription = validateJobDescription(req.body?.jobDescription, true);

  const { modelUsed, result } = await geminiService.matchJobDescription(
    resumeText,
    jobDescription,
    jobTitle
  );

  const saved = analysisService.createAnalysis({
    resumeId,
    analysisType: 'job_match',
    jobTitle,
    jobDescription,
    matchPercentage: result.matchPercentage,
    modelUsed,
    result,
  });

  return sendSuccess(res, 201, 'Job description matching completed successfully.', saved);
}

/**
 * POST /api/analyses/skill-gap
 * Identifies missing/weak skills and recommends technologies and learning areas.
 */
async function skillGapHandler(req, res) {
  const { resumeId, resumeText } = resolveResumeContext(req.body);
  const jobTitle = parseOptionalJobTitle(req.body?.jobTitle);
  const jobDescription = validateJobDescription(req.body?.jobDescription, true);

  const { modelUsed, result } = await geminiService.analyzeSkillGaps(
    resumeText,
    jobDescription,
    jobTitle
  );

  const saved = analysisService.createAnalysis({
    resumeId,
    analysisType: 'skill_gap',
    jobTitle,
    jobDescription,
    modelUsed,
    result,
  });

  return sendSuccess(res, 201, 'Skill gap analysis completed successfully.', saved);
}

/**
 * POST /api/analyses/improvements
 * Generates actionable resume content and structure improvement recommendations.
 */
async function improveResumeHandler(req, res) {
  const { resumeId, resumeText } = resolveResumeContext(req.body);
  const jobTitle = parseOptionalJobTitle(req.body?.jobTitle);
  const jobDescription = validateJobDescription(req.body?.jobDescription, false);

  const { modelUsed, result } = await geminiService.suggestResumeImprovements(
    resumeText,
    jobDescription,
    jobTitle
  );

  const saved = analysisService.createAnalysis({
    resumeId,
    analysisType: 'resume_improvement',
    jobTitle,
    jobDescription,
    modelUsed,
    result,
  });

  return sendSuccess(
    res,
    201,
    'Resume improvement suggestions generated successfully.',
    saved
  );
}

/**
 * POST /api/analyses/interview-questions
 * Generates technical and HR interview questions tailored to resume & job description.
 */
async function interviewQuestionsHandler(req, res) {
  const { resumeId, resumeText } = resolveResumeContext(req.body);
  const jobTitle = parseOptionalJobTitle(req.body?.jobTitle);
  const jobDescription = validateJobDescription(req.body?.jobDescription, true);
  const questionCount = parseQuestionCount(req.body?.questionCount);

  const { modelUsed, result } = await geminiService.generateInterviewQuestions(
    resumeText,
    jobDescription,
    jobTitle,
    questionCount
  );

  const saved = analysisService.createAnalysis({
    resumeId,
    analysisType: 'interview_prep',
    jobTitle,
    jobDescription,
    modelUsed,
    result,
  });

  return sendSuccess(
    res,
    201,
    'Interview questions generated successfully.',
    saved
  );
}

/**
 * GET /api/analyses
 * Retrieves stored analysis history with optional filtering and pagination.
 */
function getAnalysisHistory(req, res) {
  const pagination = parsePagination(req.query);
  const analysisType = parseAnalysisType(req.query?.type);
  const resumeId =
    req.query?.resumeId !== undefined && req.query.resumeId !== ''
      ? parsePositiveIntegerId(req.query.resumeId, 'resumeId')
      : null;

  const data = analysisService.listAnalyses({
    resumeId,
    analysisType,
    limit: pagination.limit,
    offset: pagination.offset,
  });

  return sendSuccess(res, 200, 'Analysis history retrieved successfully.', data.items, {
    total: data.total,
    limit: data.limit,
    offset: data.offset,
  });
}

/**
 * GET /api/analyses/:id
 * Retrieves a specific analysis record by ID.
 */
function getAnalysis(req, res) {
  const id = parsePositiveIntegerId(req.params.id, 'analysisId');
  const analysis = analysisService.getAnalysisById(id);

  return sendSuccess(res, 200, 'Analysis retrieved successfully.', analysis);
}

/**
 * DELETE /api/analyses/:id
 * Deletes a specific analysis record by ID.
 */
function removeAnalysis(req, res) {
  const id = parsePositiveIntegerId(req.params.id, 'analysisId');
  const deleted = analysisService.deleteAnalysis(id);

  return sendSuccess(res, 200, 'Analysis deleted successfully.', deleted);
}

module.exports = {
  analyzeResumeHandler,
  matchJobHandler,
  skillGapHandler,
  improveResumeHandler,
  interviewQuestionsHandler,
  getAnalysisHistory,
  getAnalysis,
  removeAnalysis,
};
