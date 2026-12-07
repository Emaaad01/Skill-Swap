// Input rules from design doc section 10.4. Shape/format only; business rules live in services.
const { body } = require('express-validator');

const nameRule = () =>
  body('name')
    .isString().withMessage('Name is required')
    .trim()
    .isLength({ min: 2, max: 80 }).withMessage('Name must be 2–80 characters');

const emailRule = () =>
  body('email')
    .isString().withMessage('Email is required')
    .trim()
    .toLowerCase()
    .isLength({ max: 255 }).withMessage('Email is too long')
    .isEmail().withMessage('Must be a valid email');

/** 8–72 *bytes* (bcrypt ignores anything after 72 bytes; Arabic letters are 2 bytes each). */
const newPasswordRule = (field = 'password') =>
  body(field)
    .isString().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .custom((value) => Buffer.byteLength(value, 'utf8') <= 72).withMessage('Password is too long')
    .matches(/\p{L}/u).withMessage('Password must contain at least one letter')
    .matches(/[0-9]/).withMessage('Password must contain at least one digit');

const registerRules = [nameRule(), emailRule(), newPasswordRule()];

// Login doesn't re-check password strength: just that something was sent.
const loginRules = [
  emailRule(),
  body('password')
    .isString().withMessage('Password is required')
    .notEmpty().withMessage('Password is required')
    .isLength({ max: 200 }).withMessage('Password is too long'),
];

module.exports = { registerRules, loginRules, nameRule, emailRule, newPasswordRule };
