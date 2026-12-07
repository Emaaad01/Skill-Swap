// JWT + cookie helpers. The token lives only in an httpOnly cookie, so page JavaScript
// (and any XSS) can't read it; the browser sends it automatically on same-origin requests.
const jwt = require('jsonwebtoken');
const config = require('../config/env');

const COOKIE_NAME = 'token';

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProduction, // HTTPS only on Render; plain http works on localhost
  path: '/',
};

function signToken(user) {
  return jwt.sign({ sub: String(user.id), role: user.role }, config.jwt.secret, {
    algorithm: 'HS256',
    expiresIn: config.jwt.expiresIn,
  });
}

/** Returns the payload, or throws if the token is invalid, tampered with, or expired. */
function verifyToken(token) {
  return jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] });
}

/** Signs a token for the user and sets it as the auth cookie (cookie expires with the token). */
function setAuthCookie(res, user) {
  const token = signToken(user);
  const { exp } = jwt.decode(token);
  res.cookie(COOKIE_NAME, token, { ...cookieOptions, expires: new Date(exp * 1000) });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions);
}

module.exports = { COOKIE_NAME, signToken, verifyToken, setAuthCookie, clearAuthCookie };
