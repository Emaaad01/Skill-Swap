// npm run db:setup [-- --no-demo] [-- --reset]
// Creates the database (if missing) and runs Marwa's files from database/:
//   schema.sql → seed_reference.sql → seed_demo.sql (skip the demo with --no-demo)
// Then create the admin with `npm run seed:admin` (after the demo: demo users use ids 1–10).
// On production (NODE_ENV=production) it refuses to wipe a database that already has users,
// unless --reset is given.
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const config = require('../src/config/env');
const { connectionSecurity } = require('../src/config/dbSecurity');
const { planSetup, SCHEMA } = require('./dbSetupPlan');

const DATABASE_DIR = path.join(__dirname, '../../database');

/** Number of rows in `users`, or 0 if the table does not exist yet. */
async function countUsers(connection) {
  try {
    const [rows] = await connection.query('SELECT COUNT(*) AS n FROM users');
    return Number(rows[0].n);
  } catch (err) {
    if (err.code === 'ER_NO_SUCH_TABLE') return 0;
    throw err;
  }
}

async function main() {
  const { host, port, user, password, database, ssl } = config.db;

  // The name goes into SQL as an identifier (placeholders can't be used there), so whitelist it.
  if (!/^[A-Za-z0-9_]+$/.test(database)) {
    throw new Error(`DB_NAME "${database}" may only contain letters, digits and _`);
  }

  if (!fs.existsSync(path.join(DATABASE_DIR, SCHEMA))) {
    throw new Error(`${path.join(DATABASE_DIR, SCHEMA)} not found.`);
  }

  console.log(`[db:setup] target ${user}@${host}:${port}/${database}${ssl ? ' (TLS)' : ''}`);

  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password,
    ...connectionSecurity({ host, ssl }),
    charset: 'utf8mb4',
    multipleStatements: true, // only here, for running whole .sql files; the app pool keeps it off
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    await connection.query(`USE \`${database}\``);
    // Same as the app: dates are stored in UTC.
    await connection.query("SET time_zone = '+00:00'");

    const plan = planSetup({
      args: process.argv.slice(2),
      isProduction: config.isProduction,
      existingUsers: await countUsers(connection),
    });
    if (plan.refuse) throw new Error(plan.refuse);

    for (const name of plan.files) {
      const file = path.join(DATABASE_DIR, name);
      if (!fs.existsSync(file)) throw new Error(`${file} not found.`);
      console.log(`[db:setup] running ${name}...`);
      await connection.query(fs.readFileSync(file, 'utf8'));
    }
    console.log('[db:setup] done. Next: npm run seed:admin');
  } finally {
    await connection.end();
  }
}

main().catch((err) => {
  console.error(`[db:setup] failed: ${err.message}`);
  process.exitCode = 1;
});
