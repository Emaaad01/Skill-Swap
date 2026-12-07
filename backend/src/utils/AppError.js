// An error we expect and want to show to the client (wrong input, not found, conflict...).
// Throw it anywhere (service, controller, middleware); errorHandler turns it into the JSON envelope:
//   { "error": { "code": "NOT_FOUND", "message": "...", "details": [...] } }
class AppError extends Error {
  /**
   * @param {number} status   HTTP status code, e.g. 404
   * @param {string} code     machine-readable code from the design doc, e.g. 'NOT_FOUND'
   * @param {string} message  human-readable message for the UI
   * @param {Array}  [details] optional list, e.g. [{ field: 'email', message: 'Must be a valid email' }]
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    if (details) this.details = details;
  }

  static badRequest(message = 'Bad request', details) {
    return new AppError(400, 'BAD_REQUEST', message, details);
  }

  static unauthenticated(message = 'Authentication required') {
    return new AppError(401, 'UNAUTHENTICATED', message);
  }

  static forbidden(message = 'You are not allowed to do this') {
    return new AppError(403, 'FORBIDDEN', message);
  }

  static accountSuspended(message = 'This account has been suspended') {
    return new AppError(403, 'ACCOUNT_SUSPENDED', message);
  }

  static notFound(message = 'Not found') {
    return new AppError(404, 'NOT_FOUND', message);
  }

  static conflict(message = 'Conflict') {
    return new AppError(409, 'CONFLICT', message);
  }

  static validation(details, message = 'Invalid input') {
    return new AppError(422, 'VALIDATION_ERROR', message, details);
  }

  /** A custom skill was blocked by moderation; `reason` is shown to the user. */
  static skillRejected(reason) {
    return new AppError(422, 'SKILL_REJECTED', 'This skill cannot be added', [{ field: 'skillName', message: reason }]);
  }

  /** Free text (e.g. bio) was blocked by moderation. */
  static contentRejected(field, reason) {
    return new AppError(422, 'CONTENT_REJECTED', 'This content is not allowed', [{ field, message: reason }]);
  }

  static rateLimited(message = 'Too many requests, please try again later') {
    return new AppError(429, 'RATE_LIMITED', message);
  }

  static serviceUnavailable(message = 'Service unavailable') {
    return new AppError(503, 'SERVICE_UNAVAILABLE', message);
  }
}

module.exports = AppError;
