const db = require('../config/db');
const AppError = require('../utils/AppError');

// GET /api/health — used by Render's health check and by us to see if the DB is reachable.
async function getHealth(req, res) {
  try {
    await db.ping();
  } catch (err) {
    console.error('[health] database ping failed:', err.code || err.message);
    throw AppError.serviceUnavailable('Database is not reachable');
  }
  res.json({ data: { status: 'ok', db: 'ok' } });
}

module.exports = { getHealth };
