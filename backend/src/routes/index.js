// Mounts every feature router under /api. Add new routers here as phases land
// (admin).
const { Router } = require('express');
const healthController = require('../controllers/health.controller');
const authRoutes = require('./auth.routes');
const meRoutes = require('./me.routes');
const catalogRoutes = require('./catalog.routes');
const discoveryRoutes = require('./discovery.routes');
const swapRoutes = require('./swap.routes');
const usersRoutes = require('./users.routes');
const reportsRoutes = require('./reports.routes');

const router = Router();

router.get('/health', healthController.getHealth);
router.use('/auth', authRoutes);
router.use('/me', meRoutes);
router.use('/', catalogRoutes); // /categories, /skills
router.use('/', discoveryRoutes); // /search/users, /matches
router.use('/swaps', swapRoutes);
router.use('/users', usersRoutes);
router.use('/reports', reportsRoutes);

module.exports = router;
