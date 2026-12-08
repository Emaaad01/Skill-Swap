// Rules for ratings, reports and public profiles (design doc 10.2, 10.4).
const { body, param } = require('express-validator');
const { paginationRules } = require('../utils/pagination');

const rateSwapRules = [
  param('id').isInt({ min: 1 }).withMessage('Invalid swap id').toInt(),
  body('stars').isInt({ min: 1, max: 5 }).withMessage('Stars must be a whole number from 1 to 5').toInt(),
  body('comment')
    .optional({ values: 'null' })
    .isString().withMessage('Comment must be text')
    .trim()
    .isLength({ max: 500 }).withMessage('Comment must be at most 500 characters'),
];

const createReportRules = [
  body('reportedUserId').isInt({ min: 1 }).withMessage('Invalid user').toInt(),
  body('messageId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Invalid message').toInt(),
  body('reason')
    .isString().withMessage('Please tell us what happened')
    .trim()
    .isLength({ min: 5, max: 500 }).withMessage('Reason must be 5–500 characters'),
];

const userIdRules = [param('id').isInt({ min: 1 }).withMessage('Invalid user id').toInt()];

const userRatingsRules = [...userIdRules, ...paginationRules()];

module.exports = { rateSwapRules, createReportRules, userIdRules, userRatingsRules };
