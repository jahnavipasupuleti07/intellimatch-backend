const {
  PDFParse,
  PasswordException,
  InvalidPDFException,
  FormatError,
  VerbosityLevel,
} = require('pdf-parse');
const config = require('../config/env');
const AppError = require('../utils/appError');
const { hasPdfMagicBytes } = require('../utils/validators');

/**
 * Normalizes raw text extracted from a PDF resume.
 * @param {string} rawText
 * @returns {string}
 */
function normalizeExtractedText(rawText) {
  return rawText
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extracts and validates text content from an uploaded PDF buffer.
 * @param {Buffer} fileBuffer
 * @returns {Promise<{ text: string, pageCount: number, characterCount: number }>}
 */
async function extractTextFromPdf(fileBuffer) {
  if (!hasPdfMagicBytes(fileBuffer)) {
    throw new AppError(
      'Uploaded file does not have a valid PDF signature (%PDF-).',
      400,
      'INVALID_PDF_FILE'
    );
  }

  const parser = new PDFParse({
    data: fileBuffer,
    verbosity: VerbosityLevel.ERRORS,
  });

  try {
    const result = await parser.getText();
    const cleanedText = normalizeExtractedText(result.text || '');

    if (cleanedText.length < 30) {
      throw new AppError(
        'Could not extract sufficient readable text from the PDF. Please upload a text-based PDF resume rather than a scanned image.',
        422,
        'EMPTY_PDF_TEXT'
      );
    }

    if (cleanedText.length > config.maxResumeTextLength) {
      throw new AppError(
        `Extracted resume text exceeds the maximum allowed length of ${config.maxResumeTextLength} characters.`,
        422,
        'RESUME_TEXT_TOO_LONG'
      );
    }

    return {
      text: cleanedText,
      pageCount: Number.isInteger(result.total) && result.total > 0 ? result.total : 1,
      characterCount: cleanedText.length,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    if (error instanceof PasswordException) {
      throw new AppError(
        'Password-protected PDFs are not supported. Please upload an unlocked PDF resume.',
        422,
        'ENCRYPTED_PDF_NOT_SUPPORTED'
      );
    }
    if (error instanceof InvalidPDFException || error instanceof FormatError) {
      throw new AppError(
        'The uploaded PDF file appears corrupted or malformed.',
        400,
        'CORRUPTED_PDF_FILE'
      );
    }
    throw new AppError(
      'Failed to extract text from the uploaded PDF file.',
      500,
      'PDF_EXTRACTION_FAILED'
    );
  } finally {
    await parser.destroy().catch(() => {});
  }
}

module.exports = {
  extractTextFromPdf,
  normalizeExtractedText,
};
