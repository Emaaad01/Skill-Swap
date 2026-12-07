// CSRF guard (design doc section 8): state-changing API requests that carry a body must be JSON.
// A malicious site can only auto-submit HTML forms (urlencoded / text/plain / multipart), never
// a JSON body, so together with the sameSite=lax cookie it can't act as the logged-in user.
// multipart/form-data is let through for the avatar upload route (multer checks it there).
const AppError = require('../utils/AppError');

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Bodyless requests (e.g. POST /auth/logout) are fine. Browsers send "Content-Length: 0" for
// them, which req.is() would still treat as "has a body", so check the length ourselves.
function hasBody(req) {
  return req.headers['transfer-encoding'] !== undefined || Number(req.headers['content-length']) > 0;
}

function requireJson(req, res, next) {
  if (
    STATE_CHANGING.has(req.method) &&
    hasBody(req) &&
    !req.is(['application/json', 'multipart/form-data'])
  ) {
    throw AppError.badRequest('Content-Type must be application/json');
  }
  next();
}

module.exports = requireJson;
