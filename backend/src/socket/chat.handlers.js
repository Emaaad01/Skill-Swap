// Chat events from the browser (design doc section 11). The rules live in chat.service, shared
// with the REST routes. Every event with an ack answers { ...result } or { error: { code, message } }.
const chatService = require('../services/chat.service');
const users = require('../repositories/user.repository');
const notifier = require('../services/notifier');
const AppError = require('../utils/AppError');

const SEND_LIMIT = 10; // messages
const SEND_WINDOW_MS = 10_000; // per 10 seconds, per socket

function toId(value, field) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw AppError.validation([{ field, message: `Invalid ${field}` }]);
  return id;
}

function errorBody(err) {
  if (err instanceof AppError) {
    const body = { code: err.code, message: err.message };
    if (err.details) body.details = err.details;
    return body;
  }
  console.error('[socket]', err);
  return { code: 'INTERNAL', message: 'Something went wrong' };
}

/** Wraps an async handler: validates the payload shape, answers through the ack callback. */
function withAck(handler) {
  return (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    const data = payload && typeof payload === 'object' ? payload : {};
    Promise.resolve()
      .then(() => handler(data))
      .then((result) => reply(result))
      .catch((err) => reply({ error: errorBody(err) }));
  };
}

function registerChatHandlers(socket) {
  const userId = socket.data.user.id;
  const sentAt = []; // timestamps of recent chat:send, for the rate limit

  // Open a chat: only the two parties of an accepted/completed swap may join its room.
  socket.on(
    'chat:join',
    withAck(async ({ swapId }) => {
      const id = toId(swapId, 'swapId');
      await chatService.assertChatAccess(userId, id);
      socket.join(notifier.swapRoom(id));
      return { ok: true };
    }),
  );

  socket.on('chat:leave', (payload) => {
    const id = Number(payload?.swapId);
    if (Number.isInteger(id) && id > 0) socket.leave(notifier.swapRoom(id));
  });

  socket.on(
    'chat:send',
    withAck(async ({ swapId, body }) => {
      const id = toId(swapId, 'swapId');

      const now = Date.now();
      while (sentAt.length && sentAt[0] <= now - SEND_WINDOW_MS) sentAt.shift();
      if (sentAt.length >= SEND_LIMIT) throw AppError.rateLimited('Slow down: at most 10 messages every 10 seconds');
      sentAt.push(now);

      // A long-lived socket must not outlive a suspension: re-check the account on every send.
      const fresh = await users.findById(userId);
      if (!fresh || fresh.status !== 'active') {
        setImmediate(() => socket.disconnect(true));
        throw AppError.accountSuspended();
      }

      const message = await chatService.sendMessage(userId, id, body); // saved, then broadcast
      return { message };
    }),
  );

  // "is typing…": not stored, only for sockets already inside the chat room.
  socket.on('chat:typing', (payload) => {
    const id = Number(payload?.swapId);
    const room = notifier.swapRoom(id);
    if (socket.rooms.has(room)) socket.to(room).emit('chat:typing', { swapId: id, userId });
  });

  socket.on(
    'chat:read',
    withAck(async ({ swapId, lastMessageId }) => {
      await chatService.markRead(userId, toId(swapId, 'swapId'), toId(lastMessageId, 'lastMessageId'));
      return { ok: true };
    }),
  );
}

module.exports = { registerChatHandlers, SEND_LIMIT, SEND_WINDOW_MS };
