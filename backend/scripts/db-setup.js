// npm run db:setup
// Creates the database (if missing) and runs database/schema.sql then database/seed.sql.
// The SQL files belong to Marwa; this script only runs them against the DB in backend/.env.
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const config = require('../src/config/env');
const { connectionSecurity } = require('../src/config/dbSecurity');

const DATABASE_DIR = path.join(__dirname, '../../database');
const FILES = ['schema.sql', 'seed.sql'];

async function main() {
  const { host, port, user, password, database, ssl } = config.db;

  // The name goes into SQL as an identifier (placeholders can't be used there), so whitelist it.
  if (!/^[A-Za-z0-9_]+$/.test(database)) {
    throw new Error(`DB_NAME "${database}" may only contain letters, digits and _`);
  }

  const files = FILES.map((name) => ({ name, file: path.join(DATABASE_DIR, name) }));
  const schema = files[0];
  if (!fs.existsSync(schema.file)) {
    throw new Error(`${schema.file} not found yet (Marwa's P0 task). Nothing to run.`);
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

    for (const { name, file } of files) {
      if (!fs.existsSync(file)) {
        console.log(`[db:setup] skip ${name} (not found)`);
        continue;
      }
      console.log(`[db:setup] running ${name}...`);
      await connection.query(fs.readFileSync(file, 'utf8'));
    }
    console.log('[db:setup] done');
  } finally {
    await connection.end();
  }
}

main().catch((err) => {
  console.error(`[db:setup] failed: ${err.message}`);
  process.exitCode = 1;
});
