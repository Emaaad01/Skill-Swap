// Rules for /api/swaps (design doc 10.2, 10.4).
const { body, param, query } = require('express-validator');
const { paginationRules } = require('../utils/pagination');

const BOXES = ['incoming', 'outgoing', 'all'];
const STATUSES = ['pending', 'accepted', 'rejected', 'cancelled', 'completed'];

const id = (location, field, message) => location(field).isInt({ min: 1 }).withMessage(message).toInt();

const createSwapRules = [
  id(body, 'receiverId', 'Invalid user'),
  id(body, 'offeredSkillId', 'Choose a skill you will teach'),
  id(body, 'requestedSkillId', 'Choose a skill you want to learn'),
  body('message')
    .optional({ values: 'null' })
    .isString().withMessage('Message must be text')
    .trim()
    .isLength({ max: 500 }).withMessage('Message must be at most 500 characters'),
];

const listSwapsRules = [
  query('box').optional().isIn(BOXES).withMessage(`Box must be one of: ${BOXES.join(', ')}`),
  query('status').optional().isIn(STATUSES).withMessage(`Status must be one of: ${STATUSES.join(', ')}`),
  ...paginationRules(),
];

const swapIdRules = [id(param, 'id', 'Invalid swap id')];

module.exports = { createSwapRules, listSwapsRules, swapIdRules, BOXES, STATUSES };
