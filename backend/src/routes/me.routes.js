// Everything under /api/me needs a logged-in user. Profile update, password, avatar and
// my-skills routes join this router in P2 / P3.
const { Router } = require('express');
const controller = require('../controllers/me.controller');
const { requireAuth } = require('../middlewares/auth');

const router = Router();

router.use(requireAuth);

router.get('/', controller.getMe);

module.exports = router;
