// One shared mysql2 connection pool for the whole app (promise API).
// Always use placeholders: pool.query('SELECT ... WHERE id = ?', [id]); never build SQL with strings.
const mysql = require('mysql2/promise');
const config = require('./env');
const { connectionSecurity } = require('./dbSecurity');

const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  ...connectionSecurity(config.db),
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: 10,
  connectTimeout: 5000,
  // Keep DATETIME values as JS Date objects in UTC so local and Render behave the same.
  timezone: 'Z',
  // DECIMAL (e.g. rating_avg) comes back as a number, not a string.
  decimalNumbers: true,
});

// `timezone: 'Z'` only tells mysql2 how to read dates. The server fills CURRENT_TIMESTAMP in its own
// time zone, which on a Windows MySQL is local time (Jordan, UTC+3), so new rows would look 3 hours
// in the future. Every new connection is switched to UTC before its first query runs.
pool.pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'", (err) => {
    if (err) console.error('[db] could not set time_zone to UTC:', err.code || err.message);
  });
});

/** Runs SELECT 1; resolves true if the database answers. */
async function ping() {
  await pool.query('SELECT 1');
  return true;
}

/**
 * Runs `work(conn)` inside a transaction: COMMIT if it resolves, ROLLBACK if it throws.
 * Every query that must be part of the transaction has to use `conn`, not `pool`.
 *   await withTransaction(async (conn) => { await conn.query(...); await conn.query(...); });
 */
async function withTransaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, ping, withTransaction };
