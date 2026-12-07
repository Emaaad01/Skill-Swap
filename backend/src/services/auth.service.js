// Business rules for register / login. No req/res here: controllers handle HTTP.
const bcrypt = require('bcryptjs');
const users = require('../repositories/user.repository');
const AppError = require('../utils/AppError');

const BCRYPT_COST = 10;
const INVALID_CREDENTIALS = 'Invalid email or password';

// When the email doesn't exist we still run bcrypt.compare against this hash, so a wrong email
// and a wrong password take about the same time (attackers can't probe which emails are registered).
const DUMMY_HASH = bcrypt.hashSync('timing-safe-dummy-password-1', BCRYPT_COST);

async function register({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  let id;
  try {
    id = await users.create({ name, email, passwordHash });
  } catch (err) {
    // UNIQUE(email) in the DB is the real guard: it also covers two sign-ups at the same moment.
    if (err.code === 'ER_DUP_ENTRY') {
      throw AppError.conflict('An account with this email already exists');
    }
    throw err;
  }
  return users.findById(id);
}

async function login({ email, password }) {
  const credentials = await users.findCredentialsByEmail(email);
  const passwordOk = await bcrypt.compare(password, credentials ? credentials.passwordHash : DUMMY_HASH);

  // Same message for "no such email" and "wrong password".
  if (!credentials || !passwordOk) throw AppError.unauthenticated(INVALID_CREDENTIALS);
  if (credentials.status === 'suspended') throw AppError.accountSuspended();

  return users.findById(credentials.id);
}

module.exports = { register, login, BCRYPT_COST };
