const { Router } = require('express');
const controller = require('../controllers/auth.controller');
const validate = require('../middlewares/validate');
const { authLimiter } = require('../middlewares/rateLimit');
const { registerRules, loginRules } = require('../validators/auth.validators');

const router = Router();

router.post('/register', authLimiter, validate(registerRules), controller.register);
router.post('/login', authLimiter, validate(loginRules), controller.login);
router.post('/logout', controller.logout);

module.exports = router;
