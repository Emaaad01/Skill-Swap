// Rules for /api/admin/* (docs/handoff-frontend.md "Admin").
const { body, param, query } = require('express-validator');
const { paginationRules } = require('../utils/pagination');

const SKILL_STATUSES = ['pending', 'approved', 'rejected'];
const USER_STATUSES = ['active', 'suspended'];
const REPORT_STATUSES = ['open', 'resolved', 'dismissed'];
const SKILL_NAME_PATTERN = /^[\p{L}\p{M}\p{N} +#.-]+$/u;

const idParam = () => param('id').isInt({ min: 1 }).withMessage('Invalid id').toInt();

const categoryName = () =>
  body('name')
    .isString().withMessage('Name is required')
    .trim()
    .isLength({ min: 2, max: 60 }).withMessage('Category name must be 2–60 characters');

const skillName = (chain) =>
  chain
    .isString().withMessage('Skill name must be text')
    .trim()
    .isLength({ min: 2, max: 80 }).withMessage('Skill name must be 2–80 characters')
    .matches(SKILL_NAME_PATTERN).withMessage('Skill name may only contain letters, digits, spaces and + # . -');

/** categoryId: a positive id, or null to remove the category. */
const nullableCategoryId = () =>
  body('categoryId')
    .optional()
    .custom((value) => value === null || (Number.isInteger(Number(value)) && Number(value) >= 1))
    .withMessage('Invalid category')
    .customSanitizer((value) => (value === null ? null : Number(value)));

// --- categories
const createCategoryRules = [categoryName()];
const renameCategoryRules = [idParam(), categoryName()];

// --- skills
const listSkillsRules = [
  query('status').optional().isIn(SKILL_STATUSES).withMessage(`Status must be one of: ${SKILL_STATUSES.join(', ')}`),
  query('q').optional().isString().trim().isLength({ max: 80 }).withMessage('Search text is too long'),
  query('categoryId').optional().isInt({ min: 1 }).withMessage('Invalid category').toInt(),
  ...paginationRules(),
];

const createSkillRules = [skillName(body('name')), nullableCategoryId()];

const updateSkillRules = [
  idParam(),
  skillName(body('name').optional()),
  nullableCategoryId(),
  body('status').optional().isIn(['approved', 'rejected']).withMessage('Status must be "approved" or "rejected"'),
  body('rejectionReason').custom((value, { req }) => {
    const missing = value === undefined || value === null || String(value).trim() === '';
    if (req.body?.status === 'rejected' && missing) throw new Error('Write a reason when rejecting a skill');
    return true;
  }),
  body('rejectionReason')
    .optional({ values: 'null' })
    .isString().withMessage('Reason must be text')
    .trim()
    .isLength({ min: 5, max: 255 }).withMessage('Reason must be 5–255 characters'),
];

// --- users
const listUsersRules = [
  query('q').optional().isString().trim().isLength({ max: 255 }).withMessage('Search text is too long'),
  query('status').optional().isIn(USER_STATUSES).withMessage(`Status must be one of: ${USER_STATUSES.join(', ')}`),
  ...paginationRules(),
];

const setUserStatusRules = [
  idParam(),
  body('status').isIn(USER_STATUSES).withMessage(`Status must be one of: ${USER_STATUSES.join(', ')}`),
];

// --- reports
const listReportsRules = [
  query('status').optional().isIn(REPORT_STATUSES).withMessage(`Status must be one of: ${REPORT_STATUSES.join(', ')}`),
  ...paginationRules(),
];

const closeReportRules = [
  idParam(),
  body('status').isIn(['resolved', 'dismissed']).withMessage('Status must be "resolved" or "dismissed"'),
];

const idRules = [idParam()];

module.exports = {
  createCategoryRules,
  renameCategoryRules,
  listSkillsRules,
  createSkillRules,
  updateSkillRules,
  listUsersRules,
  setUserStatusRules,
  listReportsRules,
  closeReportRules,
  idRules,
};
