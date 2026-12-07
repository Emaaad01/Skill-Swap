// npm run seed:admin
// Creates the first admin (or promotes an existing account and resets its password).
// Reads ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD from backend/.env, so no password is ever committed.
const bcrypt = require('bcryptjs');
const config = require('../src/config/env');
const db = require('../src/config/db');
const users = require('../src/repositories/user.repository');
const { BCRYPT_COST } = require('../src/services/auth.service');

function readAdminFromEnv() {
  const name = (process.env.ADMIN_NAME || 'Admin').trim();
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  const problems = [];
  if (name.length < 2 || name.length > 80) problems.push('ADMIN_NAME must be 2–80 characters');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push('ADMIN_EMAIL must be a valid email');
  if (
    password.length < 8 ||
    Buffer.byteLength(password, 'utf8') > 72 ||
    !/\p{L}/u.test(password) ||
    !/[0-9]/.test(password)
  ) {
    problems.push('ADMIN_PASSWORD must be 8–72 characters with at least one letter and one digit');
  }
  if (problems.length) throw new Error(`Fix backend/.env:\n  - ${problems.join('\n  - ')}`);

  return { name, email, password };
}

async function main() {
  const { name, email, password } = readAdminFromEnv();
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  await users.upsertAdmin({ name, email, passwordHash });
  console.log(`[seed:admin] admin ready: ${email} on ${config.db.host}/${config.db.database}`);
}

main()
  .catch((err) => {
    console.error(`[seed:admin] failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => db.pool.end());
