// requireAuth: only logged-in, active users pass; sets req.user.
// requireAdmin: use after requireAuth on admin routes.
const users = require('../repositories/user.repository');
const AppError = require('../utils/AppError');
const { COOKIE_NAME, verifyToken } = require('../utils/authToken');

async function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) throw AppError.unauthenticated();

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw AppError.unauthenticated('Your session is invalid or has expired, please log in again');
  }

  // Load the user from the DB on every request (not just trust the token), so a suspension
  // or role change takes effect immediately, even while the old token is still valid.
  const user = await users.findById(payload.sub);
  if (!user) throw AppError.unauthenticated('Your session is invalid or has expired, please log in again');
  if (user.status === 'suspended') throw AppError.accountSuspended();

  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') throw AppError.forbidden('Admins only');
  next();
}

module.exports = { requireAuth, requireAdmin };
