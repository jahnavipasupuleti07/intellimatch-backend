/**
 * Sends a standardized JSON success response.
 * @param {import('express').Response} res
 * @param {number} statusCode
 * @param {string} message
 * @param {unknown} [data=null]
 * @param {Record<string, unknown> | null} [meta=null]
 */
function sendSuccess(res, statusCode, message, data = null, meta = null) {
  const payload = {
    success: true,
    message,
  };

  if (data !== null) {
    payload.data = data;
  }

  if (meta !== null) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}

/**
 * Sends a standardized JSON error response.
 * @param {import('express').Response} res
 * @param {number} statusCode
 * @param {string} code
 * @param {string} message
 * @param {unknown} [details=null]
 */
function sendError(res, statusCode, code, message, details = null) {
  const errorBody = {
    code,
    message,
  };

  if (details !== null && details !== undefined) {
    errorBody.details = details;
  }

  return res.status(statusCode).json({
    success: false,
    error: errorBody,
  });
}

module.exports = {
  sendSuccess,
  sendError,
};
