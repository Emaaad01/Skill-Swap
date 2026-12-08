// /api/admin/* — every route needs a logged-in ADMIN (others get 403).
const { Router } = require('express');
const c = require('../controllers/admin.controller');
const { requireAuth, requireAdmin } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const v = require('../validators/admin.validators');

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/stats', c.stats);

router.get('/categories', c.listCategories);
router.post('/categories', validate(v.createCategoryRules), c.createCategory);
router.patch('/categories/:id', validate(v.renameCategoryRules), c.renameCategory);
router.delete('/categories/:id', validate(v.idRules), c.deleteCategory);

router.get('/skills', validate(v.listSkillsRules), c.listSkills);
router.post('/skills', validate(v.createSkillRules), c.createSkill);
router.patch('/skills/:id', validate(v.updateSkillRules), c.updateSkill);
router.delete('/skills/:id', validate(v.idRules), c.deleteSkill);

router.get('/users', validate(v.listUsersRules), c.listUsers);
router.patch('/users/:id', validate(v.setUserStatusRules), c.setUserStatus);

router.get('/reports', validate(v.listReportsRules), c.listReports);
router.patch('/reports/:id', validate(v.closeReportRules), c.closeReport);

module.exports = router;
