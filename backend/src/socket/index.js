// Socket.IO on the same HTTP server as Express (same origin → no CORS, the browser sends the
// login cookie with the handshake). The client script is served at /socket.io/socket.io.js.
const { Server } = require('socket.io');
const cookie = require('cookie');
const users = require('../repositories/user.repository');
const { COOKIE_NAME, verifyToken } = require('../utils/authToken');
const notifier = require('../services/notifier');
const { registerChatHandlers } = require('./chat.handlers');

function authError(code, message) {
  const err = new Error(message);
  err.data = { code }; // the client sees it as err.data.code in its "connect_error" handler
  return err;
}

/** Handshake auth: same checks as requireAuth (valid token + user loaded from DB + not suspended). */
async function authenticate(socket, next) {
  try {
    const token = cookie.parse(socket.request.headers.cookie || '')[COOKIE_NAME];
    if (!token) return next(authError('UNAUTHENTICATED', 'Authentication required'));

    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      return next(authError('UNAUTHENTICATED', 'Your session is invalid or has expired'));
    }

    const user = await users.findById(payload.sub);
    if (!user) return next(authError('UNAUTHENTICATED', 'Your session is invalid or has expired'));
    if (user.status === 'suspended') return next(authError('ACCOUNT_SUSPENDED', 'This account has been suspended'));

    socket.data.user = user;
    next();
  } catch (err) {
    console.error('[socket] auth failed:', err);
    next(authError('INTERNAL', 'Something went wrong'));
  }
}

function attachSocket(httpServer) {
  const io = new Server(httpServer);

  io.use(authenticate);
  io.on('connection', (socket) => {
    socket.join(notifier.userRoom(socket.data.user.id));
    registerChatHandlers(socket);
  });

  notifier.attach(io);
  return io;
}

module.exports = { attachSocket };
