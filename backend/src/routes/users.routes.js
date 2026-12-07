// Public profiles of other users (logged-in users only, design doc 10.2).
const { Router } = require('express');
const controller = require('../controllers/feedback.controller');
const { requireAuth } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { userIdRules, userRatingsRules } = require('../validators/feedback.validators');

const router = Router();

router.use(requireAuth);

router.get('/:id', validate(userIdRules), controller.getUser);
router.get('/:id/ratings', validate(userRatingsRules), controller.getUserRatings);

module.exports = router;
