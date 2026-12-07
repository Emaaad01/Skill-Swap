// Mounts every feature router under /api. Add new routers here as phases land
// (auth, me, users, catalog, search, matches, swaps, reports, admin).
const { Router } = require('express');
const healthController = require('../controllers/health.controller');

const router = Router();

router.get('/health', healthController.getHealth);

module.exports = router;
