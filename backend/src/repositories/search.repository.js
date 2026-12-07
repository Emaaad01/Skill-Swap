// Search users by the skills they OFFER (design doc D17, section 7 contract).
// One result row per (user, matching offered skill), so a card can show which skill matched.
//
// First working version. Marwa owns this file: she may replace the SQL freely as long as
// searchUsersBySkill keeps its signature and return shape.
const { pool } = require('../config/db');
const { escapeLike } = require('../utils/sql');

const FROM = `
  FROM user_skills us
  JOIN skills s ON s.id = us.skill_id
  JOIN users u  ON u.id = us.user_id`;

const ORDER_BY = {
  rating: 'u.rating_avg DESC, u.rating_count DESC, us.id DESC',
  newest: 'us.created_at DESC, us.id DESC', // most recently listed offers first
};

function buildWhere({ q, categoryId, city, mode, level, excludeUserId }) {
  const where = ["us.type = 'offer'", "s.status = 'approved'", "u.status = 'active'"];
  const params = [];

  if (excludeUserId) {
    where.push('u.id <> ?');
    params.push(excludeUserId);
  }
  if (q) {
    where.push('s.name_normalized LIKE ?');
    params.push(`%${escapeLike(q)}%`);
  }
  if (categoryId) {
    where.push('s.category_id = ?');
    params.push(categoryId);
  }
  if (city) {
    where.push('u.city = ?'); // utf8mb4_unicode_ci: case-insensitive
    params.push(city);
  }
  if (mode === 'online' || mode === 'in_person') {
    // Someone who accepts "both" also fits an online (or in-person) search.
    where.push("u.learning_mode IN (?, 'both')");
    params.push(mode);
  } else if (mode === 'both') {
    where.push("u.learning_mode = 'both'");
  }
  if (level) {
    where.push('us.level = ?');
    params.push(level);
  }

  return { sql: `WHERE ${where.join(' AND ')}`, params };
}

/**
 * @param {object} p
 * @param {string} [p.q]  search text, ALREADY normalized (search.service calls normalize())
 * @param {number} [p.categoryId] @param {string} [p.city]
 * @param {'online'|'in_person'|'both'} [p.mode] @param {'beginner'|'intermediate'|'expert'} [p.level]
 * @param {'rating'|'newest'} p.sort @param {number} p.limit @param {number} p.offset
 * @param {number} [p.excludeUserId]  the searcher, so they don't find themselves
 * @returns {Promise<{ rows: Array<{ id, name, avatarUrl, city, learningMode, ratingAvg, ratingCount,
 *   skill: { id, name, level } }>, total: number }>}
 */
async function searchUsersBySkill({ q, categoryId, city, mode, level, sort, limit, offset, excludeUserId }) {
  const where = buildWhere({ q, categoryId, city, mode, level, excludeUserId });

  const [[rows], [countRows]] = await Promise.all([
    pool.query(
      `SELECT u.id, u.name, u.avatar_url, u.city, u.learning_mode, u.rating_avg, u.rating_count,
              s.id AS skill_id, s.name AS skill_name, us.level
       ${FROM} ${where.sql}
       ORDER BY ${ORDER_BY[sort] || ORDER_BY.rating}
       LIMIT ? OFFSET ?`,
      [...where.params, limit, offset],
    ),
    pool.query(`SELECT COUNT(*) AS total ${FROM} ${where.sql}`, where.params),
  ]);

  return {
    rows: rows.map((r) => ({
      id: r.id,
      name: r.name,
      avatarUrl: r.avatar_url,
      city: r.city,
      learningMode: r.learning_mode,
      ratingAvg: Number(r.rating_avg),
      ratingCount: r.rating_count,
      skill: { id: r.skill_id, name: r.skill_name, level: r.level },
    })),
    total: Number(countRows[0].total),
  };
}

module.exports = { searchUsersBySkill };
