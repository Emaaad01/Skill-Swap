const { matchedData } = require('express-validator');
const chatService = require('../services/chat.service');

const DEFAULT_MESSAGE_LIMIT = 30;

// GET /api/swaps/:id/messages?after=|before=&limit=  → { data: [...oldest first], meta: { hasMore } }
async function list(req, res) {
  const { id, after, before, limit } = matchedData(req, { locations: ['params', 'query'] });
  const { rows, hasMore } = await chatService.listMessages(req.user.id, id, {
    after,
    before,
    limit: limit || DEFAULT_MESSAGE_LIMIT,
  });
  res.json({ data: rows, meta: { hasMore } });
}

// POST /api/swaps/:id/messages — fallback when the socket isn't connected
async function send(req, res) {
  const { id, body } = matchedData(req, { locations: ['params', 'body'] });
  res.status(201).json({ data: await chatService.sendMessage(req.user.id, id, body) });
}

module.exports = { list, send };
