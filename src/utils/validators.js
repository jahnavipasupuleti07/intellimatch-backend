const config = require('../config/env');
const AppError = require('./appError');

const VALID_ANALYSIS_TYPES = [
  'resume_analysis',
  'job_match',
  'skill_gap',
  'resume_improvement',
  'interview_prep',
];

/**
 * Validates and parses a positive integer ID (from route params or request body).
 * @param {unknown} rawId
 * @param {string} [fieldName='id']
 * @returns {number}
 */
function parsePositiveIntegerId(rawId, fieldName = 'id') {
  if (typeof rawId === 'number') {
    if (Number.isInteger(rawId) && rawId > 0) {
      return rawId;
    }
    throw new AppError(`${fieldName} must be a positive integer.`, 400, 'INVALID_ID');
  }

  if (typeof rawId === 'string' && /^\d+$/.test(rawId.trim())) {
    const parsed = Number.parseInt(rawId.trim(), 10);
    if (parsed > 0) {
      return parsed;
    }
  }

  throw new AppError(`${fieldName} must be a positive integer.`, 400, 'INVALID_ID');
}

/**
 * Validates that a buffer begins with the standard PDF magic signature (%PDF-).
 * @param {Buffer} buffer
 * @returns {boolean}
 */
function hasPdfMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
    return false;
  }
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

/**
 * Validates a required or optional string field with length constraints.
 * @param {unknown} value
 * @param {object} options
 * @param {string} options.fieldName
 * @param {boolean} [options.required=true]
 * @param {number} [options.minLength=1]
 * @param {number} [options.maxLength=10000]
 * @returns {string | null}
 */
function validateTextField(value, { fieldName, required = true, minLength = 1, maxLength = 10000 }) {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    if (!required) {
      return null;
    }
    throw new AppError(`${fieldName} is required.`, 400, 'VALIDATION_ERROR');
  }

  if (typeof value !== 'string') {
    throw new AppError(`${fieldName} must be a string.`, 400, 'VALIDATION_ERROR');
  }

  const trimmed = value.trim();
  if (trimmed.length < minLength) {
    throw new AppError(
      `${fieldName} must be at least ${minLength} characters long.`,
      400,
      'VALIDATION_ERROR'
    );
  }

  if (trimmed.length > maxLength) {
    throw new AppError(
      `${fieldName} must not exceed ${maxLength} characters.`,
      400,
      'VALIDATION_ERROR'
    );
  }

  return trimmed;
}

/**
 * Validates pagination query parameters (limit and offset).
 * @param {Record<string, unknown>} query
 * @returns {{ limit: number, offset: number }}
 */
function parsePagination(query = {}) {
  let limit = 20;
  let offset = 0;

  if (query.limit !== undefined) {
    const parsedLimit = Number.parseInt(String(query.limit), 10);
    if (Number.isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      throw new AppError('limit must be an integer between 1 and 100.', 400, 'VALIDATION_ERROR');
    }
    limit = parsedLimit;
  }

  if (query.offset !== undefined) {
    const parsedOffset = Number.parseInt(String(query.offset), 10);
    if (Number.isNaN(parsedOffset) || parsedOffset < 0) {
      throw new AppError('offset must be a non-negative integer.', 400, 'VALIDATION_ERROR');
    }
    offset = parsedOffset;
  }

  return { limit, offset };
}

/**
 * Validates an optional analysis type filter.
 * @param {unknown} rawType
 * @returns {string | null}
 */
function parseAnalysisType(rawType) {
  if (rawType === undefined || rawType === null || rawType === '') {
    return null;
  }
  if (typeof rawType !== 'string' || !VALID_ANALYSIS_TYPES.includes(rawType)) {
    throw new AppError(
      `Invalid analysis type. Allowed values: ${VALID_ANALYSIS_TYPES.join(', ')}.`,
      400,
      'VALIDATION_ERROR'
    );
  }
  return rawType;
}

/**
 * Validates optional questionCount for interview preparation.
 * @param {unknown} rawCount
 * @returns {number}
 */
function parseQuestionCount(rawCount) {
  if (rawCount === undefined || rawCount === null) {
    return 10;
  }
  const parsed = typeof rawCount === 'number' ? rawCount : Number.parseInt(String(rawCount), 10);
  if (!Number.isInteger(parsed) || parsed < 2 || parsed > 20) {
    throw new AppError('questionCount must be an integer between 2 and 20.', 400, 'VALIDATION_ERROR');
  }
  return parsed;
}

/**
 * Validates job description input using standard configured bounds.
 * @param {unknown} rawJobDescription
 * @param {boolean} [required=true]
 * @returns {string | null}
 */
function validateJobDescription(rawJobDescription, required = true) {
  return validateTextField(rawJobDescription, {
    fieldName: 'jobDescription',
    required,
    minLength: config.minJobDescriptionLength,
    maxLength: config.maxJobDescriptionLength,
  });
}

module.exports = {
  VALID_ANALYSIS_TYPES,
  parsePositiveIntegerId,
  hasPdfMagicBytes,
  validateTextField,
  parsePagination,
  parseAnalysisType,
  parseQuestionCount,
  validateJobDescription,
};
