// Everything under /api/me needs a logged-in user.
const { Router } = require('express');
const controller = require('../controllers/me.controller');
const mySkills = require('../controllers/mySkills.controller');
const { addSkillRules, updateSkillRules, skillIdRules } = require('../validators/skills.validators');
const { requireAuth } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { uploadAvatar } = require('../middlewares/upload');
const { updateProfileRules, changePasswordRules } = require('../validators/me.validators');

const router = Router();

router.use(requireAuth);

router.get('/', controller.getMe);
router.patch('/', validate(updateProfileRules), controller.updateMe);
router.patch('/password', validate(changePasswordRules), controller.changePassword);
router.put('/avatar', uploadAvatar, controller.uploadAvatar);
router.delete('/avatar', controller.deleteAvatar);

router.get('/skills', mySkills.list);
router.post('/skills', validate(addSkillRules), mySkills.add);
router.patch('/skills/:id', validate(updateSkillRules), mySkills.update);
router.delete('/skills/:id', validate(skillIdRules), mySkills.remove);

module.exports = router;
