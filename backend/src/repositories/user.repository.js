// SQL for the users table. Returns plain camelCase objects; password_hash only leaves this file
// through findCredentialsByEmail(), which exists solely for the login check in auth.service.
const { pool } = require('../config/db');

const USER_COLUMNS = `id, name, email, role, status, bio, city, learning_mode,
  avatar_url, rating_avg, rating_count, created_at`;

/** DB row (snake_case) → API object (camelCase). Includes email: callers decide what is public. */
function toUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
    bio: row.bio,
    city: row.city,
    learningMode: row.learning_mode,
    avatarUrl: row.avatar_url,
    ratingAvg: Number(row.rating_avg),
    ratingCount: row.rating_count,
    createdAt: row.created_at,
  };
}

async function findById(id) {
  const [rows] = await pool.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`, [id]);
  return toUser(rows[0]);
}

/** For login only: { id, passwordHash, status } or null. */
async function findCredentialsByEmail(email) {
  const [rows] = await pool.query(
    'SELECT id, password_hash, status FROM users WHERE email = ?',
    [email],
  );
  if (!rows[0]) return null;
  return { id: rows[0].id, passwordHash: rows[0].password_hash, status: rows[0].status };
}

/**
 * Inserts a user and returns the new id.
 * A duplicate email makes MySQL throw an error with code 'ER_DUP_ENTRY'; the service handles it.
 */
async function create({ name, email, passwordHash, role = 'user' }) {
  const [result] = await pool.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
    [name, email, passwordHash, role],
  );
  return result.insertId;
}

/** Used by `npm run seed:admin`: create the admin, or promote + reset password if the email exists. */
async function upsertAdmin({ name, email, passwordHash }) {
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role, status)
     VALUES (?, ?, ?, 'admin', 'active')
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'admin', status = 'active'`,
    [name, email, passwordHash],
  );
}

module.exports = { findById, findCredentialsByEmail, create, upsertAdmin };
