const { matchedData } = require('express-validator');
const catalogService = require('../services/catalog.service');

// GET /api/categories
async function listCategories(req, res) {
  res.json({ data: await catalogService.listCategories() });
}

// GET /api/skills?q=&categoryId=
async function searchSkills(req, res) {
  // matchedData: in Express 5 req.query can't be modified, so read the validated/converted values here.
  const { q, categoryId } = matchedData(req, { locations: ['query'] });
  res.json({ data: await catalogService.searchSkills({ q, categoryId }) });
}

module.exports = { listCategories, searchSkills };
