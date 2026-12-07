// POST /api/reports — report a user (optionally one of their chat messages) to the admins.
const { Router } = require('express');
const controller = require('../controllers/feedback.controller');
const { requireAuth } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { createReportRules } = require('../validators/feedback.validators');

const router = Router();

router.post('/', requireAuth, validate(createReportRules), controller.createReport);

module.exports = router;
