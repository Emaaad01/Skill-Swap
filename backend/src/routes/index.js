// Mounts every feature router under /api.
const { Router } = require('express');
const healthController = require('../controllers/health.controller');
const authRoutes = require('./auth.routes');
const meRoutes = require('./me.routes');
const catalogRoutes = require('./catalog.routes');
const discoveryRoutes = require('./discovery.routes');
const swapRoutes = require('./swap.routes');
const usersRoutes = require('./users.routes');
const reportsRoutes = require('./reports.routes');
const adminRoutes = require('./admin.routes');

const router = Router();

router.get('/health', healthController.getHealth);
router.use('/auth', authRoutes);
router.use('/me', meRoutes);
router.use('/', catalogRoutes); // /categories, /skills
router.use('/', discoveryRoutes); // /search/users, /matches
router.use('/swaps', swapRoutes);
router.use('/users', usersRoutes);
router.use('/reports', reportsRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
