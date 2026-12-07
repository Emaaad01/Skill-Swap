// One shared mysql2 connection pool for the whole app (promise API).
// Always use placeholders: pool.query('SELECT ... WHERE id = ?', [id]); never build SQL with strings.
const mysql = require('mysql2/promise');
const config = require('./env');

const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  // TiDB Cloud requires TLS; local MySQL does not.
  ssl: config.db.ssl ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: 10,
  connectTimeout: 5000,
  // Keep DATETIME values as JS Date objects in UTC so local and Render behave the same.
  timezone: 'Z',
  // DECIMAL (e.g. rating_avg) comes back as a number, not a string.
  decimalNumbers: true,
});

/** Runs SELECT 1; resolves true if the database answers. */
async function ping() {
  await pool.query('SELECT 1');
  return true;
}

module.exports = { pool, ping };
