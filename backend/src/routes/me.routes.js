// Everything under /api/me needs a logged-in user. My-skills routes join this router in P3.
const { Router } = require('express');
const controller = require('../controllers/me.controller');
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

module.exports = router;
