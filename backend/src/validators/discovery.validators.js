// Rules for /search/users and /matches (design doc D17, 10.2).
const { query } = require('express-validator');
const { paginationRules } = require('../utils/pagination');
const { LEARNING_MODES } = require('./me.validators');
const { LEVELS } = require('./skills.validators');

const SORTS = ['rating', 'newest'];

const searchUsersRules = [
  query('q').optional().isString().trim().isLength({ max: 80 }).withMessage('Search text is too long'),
  query('categoryId').optional().isInt({ min: 1 }).withMessage('Invalid category').toInt(),
  query('city').optional().isString().trim().isLength({ max: 80 }).withMessage('City is too long'),
  query('mode').optional().isIn(LEARNING_MODES).withMessage(`Mode must be one of: ${LEARNING_MODES.join(', ')}`),
  query('level').optional().isIn(LEVELS).withMessage(`Level must be one of: ${LEVELS.join(', ')}`),
  query('sort').optional().isIn(SORTS).withMessage(`Sort must be one of: ${SORTS.join(', ')}`),
  ...paginationRules(),
];

const matchesRules = [...paginationRules()];

module.exports = { searchUsersRules, matchesRules, SORTS };
