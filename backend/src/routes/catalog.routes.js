// Public catalog (no login needed): used by the "add skill" autocomplete and search filters.
const { Router } = require('express');
const controller = require('../controllers/catalog.controller');
const validate = require('../middlewares/validate');
const { searchSkillsRules } = require('../validators/skills.validators');

const router = Router();

router.get('/categories', controller.listCategories);
router.get('/skills', validate(searchSkillsRules), controller.searchSkills);

module.exports = router;
