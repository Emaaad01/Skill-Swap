// Entry point: creates the HTTP server, attaches Socket.IO to it, and starts listening.
const http = require('node:http');
const config = require('./config/env');
const app = require('./app');
const db = require('./config/db');
const { attachSocket } = require('./socket');

const server = http.createServer(app);
const io = attachSocket(server);

server.listen(config.port, async () => {
  console.log(`Skill Swap running on http://localhost:${config.port} (${config.nodeEnv})`);
  try {
    await db.ping();
    console.log(`[db] connected to ${config.db.host}:${config.db.port}/${config.db.database}`);
  } catch (err) {
    // Don't crash: the frontend still works and /api/health reports the problem.
    console.warn(`[db] not reachable (${err.code || err.message}); check DB_* in backend/.env`);
  }
});

// Render sends SIGTERM on deploy/restart: close sockets + HTTP server, then DB connections.
function shutdown(signal) {
  console.log(`${signal} received, shutting down...`);
  io.close(async () => {
    await db.pool.end().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
