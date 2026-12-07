const { matchedData } = require('express-validator');
const swapService = require('../services/swap.service');
const { toPage, listBody } = require('../utils/pagination');

// POST /api/swaps
async function create(req, res) {
  const { receiverId, offeredSkillId, requestedSkillId, message } = matchedData(req, { locations: ['body'] });
  const swap = await swapService.createSwap(req.user.id, { receiverId, offeredSkillId, requestedSkillId, message });
  res.status(201).json({ data: swap });
}

// GET /api/swaps?box=incoming|outgoing|all&status=&page=&limit=
async function list(req, res) {
  const { box, status, page, limit } = matchedData(req, { locations: ['query'] });
  const pagination = toPage({ page, limit });
  const { rows, total } = await swapService.listSwaps(req.user.id, { box, status }, pagination);
  res.json(listBody(rows, pagination, total));
}

// GET /api/swaps/:id
async function getOne(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  res.json({ data: await swapService.getSwap(req.user.id, id) });
}

// POST /api/swaps/:id/accept | /reject | /cancel
function respondWith(action) {
  return async (req, res) => {
    const { id } = matchedData(req, { locations: ['params'] });
    res.json({ data: await swapService.respond(req.user.id, id, action) });
  };
}

// POST /api/swaps/:id/complete
async function complete(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  res.json({ data: await swapService.complete(req.user.id, id) });
}

module.exports = {
  create,
  list,
  getOne,
  accept: respondWith('accept'),
  reject: respondWith('reject'),
  cancel: respondWith('cancel'),
  complete,
};
