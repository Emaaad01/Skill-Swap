// Per-IP request limits (design doc section 13). Counters live in memory: fine for one Render
// instance; they reset when the server restarts. Disabled in tests so suites can log in freely.
const { rateLimit } = require('express-rate-limit');
const config = require('../config/env');
const AppError = require('../utils/AppError');

const FIFTEEN_MINUTES = 15 * 60 * 1000;

function limiter(limit, message) {
  return rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => config.isTest,
    handler: (req, res, next) => next(AppError.rateLimited(message)),
  });
}

/** Login + register: 10 attempts / 15 min / IP (brute-force protection). */
const authLimiter = limiter(10, 'Too many attempts, please try again in 15 minutes');

/** Whole API: 300 requests / 15 min / IP. */
const apiLimiter = limiter(300, 'Too many requests, please slow down');

module.exports = { authLimiter, apiLimiter };
