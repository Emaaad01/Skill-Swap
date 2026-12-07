// Last middleware in app.js. Every error (thrown or rejected promise; Express 5 catches async
// errors for us) ends up here and is sent in the uniform envelope from design doc section 10.1.
const AppError = require('../utils/AppError');
const config = require('../config/env');

/** 404 for any /api route that no router handled. */
function notFound(req, res, next) {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

// eslint-disable-next-line no-unused-vars -- Express recognises error handlers by their 4 arguments
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let error = err;

  // Errors thrown by express.json() (body-parser)
  if (err.type === 'entity.parse.failed') {
    error = AppError.badRequest('Malformed JSON body');
  } else if (err.type === 'entity.too.large') {
    error = new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }

  if (!(error instanceof AppError)) {
    // Unexpected bug: log everything on the server, show the client nothing internal.
    console.error(err);
    error = new AppError(
      500,
      'INTERNAL',
      config.isProduction ? 'Something went wrong' : err.message || 'Something went wrong',
    );
  }

  const body = { error: { code: error.code, message: error.message } };
  if (error.details) body.error.details = error.details;

  res.status(error.status).json(body);
}

module.exports = { notFound, errorHandler };
