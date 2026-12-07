// Chat inside a swap (design doc D11, section 11). Used by BOTH the REST routes and the
// Socket.IO handlers, so the rules are the same whichever way a message arrives.
//
// Rules: only the two parties, only once the swap is accepted (or completed).
// Persist-then-emit: a message is saved in the DB first, then broadcast. If a socket drops,
// nothing is lost: the client reloads with GET /api/swaps/:id/messages?after=<lastId>.
const messages = require('../repositories/message.repository');
const { findAsParty } = require('./swap.service');
const notifier = require('./notifier');
const AppError = require('../utils/AppError');

const CHAT_STATUSES = new Set(['accepted', 'completed']);
const MAX_BODY = 2000;

/** The swap if this user may chat in it; 404 if not a party, 409 if the chat isn't open yet. */
async function assertChatAccess(userId, swapId) {
  const swap = await findAsParty(userId, swapId);
  if (!CHAT_STATUSES.has(swap.status)) {
    throw AppError.conflict('Chat opens once the swap request is accepted');
  }
  return swap;
}

async function listMessages(userId, swapId, { after, before, limit }) {
  if (after && before) {
    throw AppError.validation([{ field: 'after', message: 'Use either after or before, not both' }]);
  }
  await assertChatAccess(userId, swapId);
  return messages.listForSwap({ swapId, after, before, limit });
}

async function sendMessage(userId, swapId, rawBody) {
  const body = typeof rawBody === 'string' ? rawBody.trim() : '';
  if (body.length === 0 || body.length > MAX_BODY) {
    throw AppError.validation([{ field: 'body', message: `Message must be 1–${MAX_BODY} characters` }]);
  }
  await assertChatAccess(userId, swapId);

  const id = await messages.create({ swapId, senderId: userId, body }); // 1) persist
  const message = await messages.findById(id);
  notifier.chatMessage(message); // 2) then emit
  return message;
}

/** The reader has seen everything up to lastMessageId; tells the other person. */
async function markRead(userId, swapId, lastMessageId) {
  await assertChatAccess(userId, swapId);
  await messages.markRead({ swapId, readerId: userId, upToId: lastMessageId });
  notifier.chatRead({ swapId, userId, lastMessageId });
}

module.exports = { assertChatAccess, listMessages, sendMessage, markRead, MAX_BODY };
