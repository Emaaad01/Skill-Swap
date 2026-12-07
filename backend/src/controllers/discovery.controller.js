const { matchedData } = require('express-validator');
const discoveryService = require('../services/discovery.service');
const { toPage, listBody } = require('../utils/pagination');

// GET /api/search/users?q=&categoryId=&city=&mode=&level=&sort=&page=&limit=
async function searchUsers(req, res) {
  const { page, limit, ...filters } = matchedData(req, { locations: ['query'] });
  const pagination = toPage({ page, limit });
  const { rows, total } = await discoveryService.searchUsers(req.user.id, filters, pagination);
  res.json(listBody(rows, pagination, total));
}

// GET /api/matches?page=&limit=
async function getMatches(req, res) {
  const pagination = toPage(matchedData(req, { locations: ['query'] }));
  const { rows, total } = await discoveryService.getMatches(req.user.id, pagination);
  res.json(listBody(rows, pagination, total));
}

module.exports = { searchUsers, getMatches };
