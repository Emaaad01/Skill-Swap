// ?page=1&limit=12 handling (design doc 10.1): limit defaults to 12, at most 50.
const { query } = require('express-validator');

const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 50;

/** express-validator rules for page / limit query params. */
const paginationRules = () => [
  query('page').optional().isInt({ min: 1, max: 100000 }).withMessage('Page must be a positive number').toInt(),
  query('limit').optional().isInt({ min: 1, max: MAX_LIMIT }).withMessage(`Limit must be 1–${MAX_LIMIT}`).toInt(),
];

/** { page, limit } from validated input (missing → defaults), plus the SQL offset. */
function toPage({ page, limit } = {}) {
  const p = page || 1;
  const l = limit || DEFAULT_LIMIT;
  return { page: p, limit: l, offset: (p - 1) * l };
}

/** The list envelope: { data: [...], meta: { page, limit, total } }. */
function listBody(data, { page, limit }, total) {
  return { data, meta: { page, limit, total } };
}

module.exports = { paginationRules, toPage, listBody, DEFAULT_LIMIT, MAX_LIMIT };
