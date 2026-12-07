// Mounts every feature router under /api. Add new routers here as phases land
// (users, search, matches, swaps, reports, admin).
const { Router } = require('express');
const healthController = require('../controllers/health.controller');
const authRoutes = require('./auth.routes');
const meRoutes = require('./me.routes');
const catalogRoutes = require('./catalog.routes');

const router = Router();

router.get('/health', healthController.getHealth);
router.use('/auth', authRoutes);
router.use('/me', meRoutes);
router.use('/', catalogRoutes); // /categories, /skills

module.exports = router;
