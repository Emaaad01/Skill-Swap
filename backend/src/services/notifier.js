// Real-time events to users (design doc section 11). Services call these functions; only this
// module knows about Socket.IO. Until socket/index.js calls attach() (and in REST-only tests)
// every function is a harmless no-op.
//
// Rooms:  user:<id>  every socket of that user (all their tabs)
//         swap:<id>  sockets that opened that swap's chat (chat:join)
let io = null;

function attach(server) {
  io = server;
}

const userRoom = (userId) => `user:${userId}`;
const swapRoom = (swapId) => `swap:${swapId}`;

/** New request → the receiver. */
function swapCreated(swap) {
  if (!io) return;
  io.to(userRoom(swap.receiver.id)).emit('swap:new', { swap: { ...swap, myRole: 'receiver' } });
}

/** Any state change → both users, each with their own myRole. */
function swapUpdated(swap) {
  if (!io) return;
  io.to(userRoom(swap.sender.id)).emit('swap:updated', { swap: { ...swap, myRole: 'sender' } });
  io.to(userRoom(swap.receiver.id)).emit('swap:updated', { swap: { ...swap, myRole: 'receiver' } });
}

/** A saved message → everyone with that chat open (including the sender's other tabs). */
function chatMessage(message) {
  if (!io) return;
  io.to(swapRoom(message.swapId)).emit('chat:message', { message });
}

function chatRead({ swapId, userId, lastMessageId }) {
  if (!io) return;
  io.to(swapRoom(swapId)).emit('chat:read', { swapId, userId, lastMessageId });
}

module.exports = { attach, swapCreated, swapUpdated, chatMessage, chatRead, userRoom, swapRoom };
