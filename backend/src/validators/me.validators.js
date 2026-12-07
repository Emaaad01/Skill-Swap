// Rules for /api/me (design doc section 10.4). Every profile field is optional in PATCH /me.
const { body } = require('express-validator');
const { newPasswordRule } = require('./auth.validators');

const LEARNING_MODES = ['online', 'in_person', 'both'];

const updateProfileRules = [
  body('name')
    .optional()
    .isString().withMessage('Name must be text')
    .trim()
    .isLength({ min: 2, max: 80 }).withMessage('Name must be 2–80 characters'),
  // null or "" clears bio / city
  body('bio')
    .optional({ values: 'null' })
    .isString().withMessage('Bio must be text')
    .trim()
    .isLength({ max: 500 }).withMessage('Bio must be at most 500 characters'),
  body('city')
    .optional({ values: 'null' })
    .isString().withMessage('City must be text')
    .trim()
    .isLength({ max: 80 }).withMessage('City must be at most 80 characters'),
  body('learningMode')
    .optional()
    .isIn(LEARNING_MODES).withMessage(`Learning mode must be one of: ${LEARNING_MODES.join(', ')}`),
];

const changePasswordRules = [
  body('currentPassword')
    .isString().withMessage('Current password is required')
    .notEmpty().withMessage('Current password is required')
    .isLength({ max: 200 }).withMessage('Current password is too long'),
  newPasswordRule('newPassword').custom((value, { req }) => {
    if (value === req.body.currentPassword) {
      throw new Error('New password must be different from the current one');
    }
    return true;
  }),
];

module.exports = { updateProfileRules, changePasswordRules, LEARNING_MODES };
