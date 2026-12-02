const path = require('node:path');
const multer = require('multer');
const config = require('../config/env');
const AppError = require('../utils/appError');

const ALLOWED_PDF_MIME_TYPES = new Set(['application/pdf', 'application/x-pdf']);

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: config.maxFileSizeBytes,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isPdfExt = ext === '.pdf';
    const isPdfMime = ALLOWED_PDF_MIME_TYPES.has((file.mimetype || '').toLowerCase());

    if (!isPdfExt || !isPdfMime) {
      return cb(
        new AppError(
          'Only PDF files (.pdf with application/pdf MIME type) are allowed.',
          400,
          'INVALID_FILE_TYPE'
        )
      );
    }

    return cb(null, true);
  },
});

/**
 * Middleware that handles single PDF resume upload under the "resume" field
 * and converts Multer errors into consistent AppError instances.
 */
function handleResumeUpload(req, res, next) {
  const singleUpload = upload.single('resume');

  singleUpload(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err instanceof AppError) {
      return next(err);
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError(
            `Uploaded file exceeds the maximum allowed size of ${config.maxFileSizeMb} MB.`,
            413,
            'FILE_TOO_LARGE'
          )
        );
      }

      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return next(
          new AppError(
            'Unexpected file field. Please upload a single PDF file using the form field name "resume".',
            400,
            'UNEXPECTED_FILE_FIELD'
          )
        );
      }

      return next(new AppError(`File upload error: ${err.message}`, 400, 'UPLOAD_ERROR'));
    }

    return next(err);
  });
}

module.exports = {
  handleResumeUpload,
};
