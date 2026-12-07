// Rules for the catalog and /me/skills (design doc section 10.4).
const { body, param, query } = require('express-validator');

const TYPES = ['offer', 'want'];
const LEVELS = ['beginner', 'intermediate', 'expert'];
// Letters (any language, incl. Arabic diacritics), digits, spaces and + # . -  → "C++", "C#", "Node.js"
const SKILL_NAME_PATTERN = /^[\p{L}\p{M}\p{N} +#.-]+$/u;

const idParam = () => param('id').isInt({ min: 1 }).withMessage('Invalid id').toInt();

const optionalCategoryId = (location) =>
  location('categoryId').optional().isInt({ min: 1 }).withMessage('Invalid category').toInt();

const descriptionRule = () =>
  body('description')
    .optional({ values: 'null' })
    .isString().withMessage('Description must be text')
    .trim()
    .isLength({ max: 300 }).withMessage('Description must be at most 300 characters');

const searchSkillsRules = [
  query('q').optional().isString().trim().isLength({ max: 80 }).withMessage('Search text is too long'),
  optionalCategoryId(query),
];

const addSkillRules = [
  body('type').isIn(TYPES).withMessage('Type must be "offer" or "want"'),
  body('skillId').custom((value, { req }) => {
    const hasId = value !== undefined && value !== null && value !== '';
    const hasName = req.body?.skillName !== undefined && req.body?.skillName !== null && req.body?.skillName !== '';
    if (hasId === hasName) throw new Error('Choose a skill from the list or type a new skill name (one of them)');
    return true;
  }),
  body('skillId').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('Invalid skill').toInt(),
  body('skillName')
    .optional({ values: 'falsy' })
    .isString().withMessage('Skill name must be text')
    .trim()
    .isLength({ min: 2, max: 80 }).withMessage('Skill name must be 2–80 characters')
    .matches(SKILL_NAME_PATTERN).withMessage('Skill name may only contain letters, digits, spaces and + # . -'),
  optionalCategoryId(body),
  body('level').custom((value, { req }) => {
    const missing = value === undefined || value === null || value === '';
    if (req.body?.type === 'offer' && missing) throw new Error('Choose your level for a skill you offer');
    if (!missing && !LEVELS.includes(value)) throw new Error(`Level must be one of: ${LEVELS.join(', ')}`);
    return true;
  }),
  descriptionRule(),
];

const updateSkillRules = [
  idParam(),
  body('level').optional().isIn(LEVELS).withMessage(`Level must be one of: ${LEVELS.join(', ')}`),
  descriptionRule(),
];

const skillIdRules = [idParam()];

module.exports = { searchSkillsRules, addSkillRules, updateSkillRules, skillIdRules, TYPES, LEVELS };
