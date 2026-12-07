// SQL for ratings (design doc D15): one rating per user per completed swap, 1–5 stars.
// users.rating_avg / rating_count are a cached summary, recomputed in the same transaction.
const { pool } = require('../config/db');

const RATING_SELECT = `
  SELECT r.id, r.swap_id, r.stars, r.comment, r.created_at,
         u.id AS rater_id, u.name AS rater_name, u.avatar_url AS rater_avatar_url
  FROM ratings r
  JOIN users u ON u.id = r.rater_id`;

function toRating(row) {
  if (!row) return null;
  return {
    id: row.id,
    swapId: row.swap_id,
    stars: row.stars,
    comment: row.comment,
    createdAt: row.created_at,
    rater: { id: row.rater_id, name: row.rater_name, avatarUrl: row.rater_avatar_url },
  };
}

async function findById(id) {
  const [rows] = await pool.query(`${RATING_SELECT} WHERE r.id = ?`, [id]);
  return toRating(rows[0]);
}

/**
 * Locks the rated user's row until the transaction ends, so two ratings for the same person
 * are processed one after the other and the recomputed average always includes both.
 */
async function lockUser(userId, conn) {
  await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
}

/** Returns the new id; UNIQUE(swap_id, rater_id) throws 'ER_DUP_ENTRY' on a second rating. */
async function create({ swapId, raterId, rateeId, stars, comment }, conn) {
  const [result] = await conn.query(
    'INSERT INTO ratings (swap_id, rater_id, ratee_id, stars, comment) VALUES (?, ?, ?, ?, ?)',
    [swapId, raterId, rateeId, stars, comment ?? null],
  );
  return result.insertId;
}

/** Recalculates the user's average (2 decimals) and count from all their ratings. */
async function recomputeUserRating(userId, conn) {
  await conn.query(
    `UPDATE users SET
       rating_avg   = (SELECT COALESCE(ROUND(AVG(stars), 2), 0) FROM ratings WHERE ratee_id = ?),
       rating_count = (SELECT COUNT(*) FROM ratings WHERE ratee_id = ?)
     WHERE id = ?`,
    [userId, userId, userId],
  );
}

/** Ratings a user received, newest first. @returns {Promise<{ rows: Array, total: number }>} */
async function listForUser({ rateeId, limit, offset }) {
  const [[rows], [countRows]] = await Promise.all([
    pool.query(`${RATING_SELECT} WHERE r.ratee_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`, [rateeId, limit, offset]),
    pool.query('SELECT COUNT(*) AS total FROM ratings WHERE ratee_id = ?', [rateeId]),
  ]);
  return { rows: rows.map(toRating), total: Number(countRows[0].total) };
}

module.exports = { findById, lockUser, create, recomputeUserRating, listForUser };
