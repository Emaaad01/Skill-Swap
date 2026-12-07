const { matchedData } = require('express-validator');
const ratingService = require('../services/rating.service');
const reportService = require('../services/report.service');
const userService = require('../services/user.service');
const { toPage, listBody } = require('../utils/pagination');

// POST /api/swaps/:id/rating
async function rateSwap(req, res) {
  const { id, stars, comment } = matchedData(req, { locations: ['params', 'body'] });
  res.status(201).json({ data: await ratingService.rateSwap(req.user.id, id, { stars, comment }) });
}

// POST /api/reports
async function createReport(req, res) {
  const { reportedUserId, messageId, reason } = matchedData(req, { locations: ['body'] });
  res.status(201).json({ data: await reportService.createReport(req.user.id, { reportedUserId, messageId, reason }) });
}

// GET /api/users/:id
async function getUser(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  res.json({ data: await userService.getPublicProfile(id) });
}

// GET /api/users/:id/ratings?page=&limit=
async function getUserRatings(req, res) {
  const { id, page, limit } = matchedData(req, { locations: ['params', 'query'] });
  const pagination = toPage({ page, limit });
  const { rows, total } = await userService.listUserRatings(id, pagination);
  res.json(listBody(rows, pagination, total));
}

module.exports = { rateSwap, createReport, getUser, getUserRatings };
