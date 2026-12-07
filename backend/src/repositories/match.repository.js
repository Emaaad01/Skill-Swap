// Mutual matching (design doc D4, section 7 contract). A match is a user who OFFERS something I
// WANT and WANTS something I OFFER. Only approved skills and active users count.
//
// First working version written from the reference query in section 7. Marwa owns this file:
// she may replace the SQL freely as long as the two exported functions keep their signatures
// and return shapes.
const { pool } = require('../config/db');

// One row per matching user, with how many skills flow each way.
const MATCHES_SQL = `
  SELECT u.id, u.name, u.avatar_url, u.city, u.learning_mode, u.rating_avg, u.rating_count,
         COUNT(DISTINCT they_teach.skill_id) AS they_teach_count,
         COUNT(DISTINCT i_teach.skill_id)    AS i_teach_count
  FROM user_skills my_want
  JOIN skills s1             ON s1.id = my_want.skill_id AND s1.status = 'approved'
  JOIN user_skills they_teach ON they_teach.skill_id = my_want.skill_id AND they_teach.type = 'offer'
  JOIN users u               ON u.id = they_teach.user_id
  JOIN user_skills their_want ON their_want.user_id = u.id AND their_want.type = 'want'
  JOIN skills s2             ON s2.id = their_want.skill_id AND s2.status = 'approved'
  JOIN user_skills i_teach    ON i_teach.user_id = my_want.user_id AND i_teach.type = 'offer'
                             AND i_teach.skill_id = their_want.skill_id
  WHERE my_want.user_id = ? AND my_want.type = 'want'
    AND u.id <> ? AND u.status = 'active'
  GROUP BY u.id, u.name, u.avatar_url, u.city, u.learning_mode, u.rating_avg, u.rating_count`;

/** Their approved offers that I want: what they can teach me. */
const THEY_TEACH_ME_SQL = `
  SELECT us.user_id, s.id AS skill_id, s.name, us.level
  FROM user_skills us
  JOIN skills s ON s.id = us.skill_id AND s.status = 'approved'
  WHERE us.user_id IN (?) AND us.type = 'offer'
    AND us.skill_id IN (SELECT skill_id FROM user_skills WHERE user_id = ? AND type = 'want')
  ORDER BY s.name`;

/** Their approved wants that I offer: what I can teach them. */
const I_TEACH_THEM_SQL = `
  SELECT us.user_id, s.id AS skill_id, s.name
  FROM user_skills us
  JOIN skills s ON s.id = us.skill_id AND s.status = 'approved'
  WHERE us.user_id IN (?) AND us.type = 'want'
    AND us.skill_id IN (SELECT skill_id FROM user_skills WHERE user_id = ? AND type = 'offer')
  ORDER BY s.name`;

function groupByUser(rows, toItem) {
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.user_id)) map.set(row.user_id, []);
    map.get(row.user_id).push(toItem(row));
  }
  return map;
}

/**
 * @returns {Promise<Array<{ id, name, avatarUrl, city, learningMode, ratingAvg, ratingCount,
 *   theyTeachMe: Array<{ skillId, name, level }>, iTeachThem: Array<{ skillId, name }>, score }>>}
 *   Best matches first: more skills exchanged, then higher rating.
 */
async function findMutualMatches(userId, { limit, offset }) {
  const [users] = await pool.query(
    `${MATCHES_SQL}
     ORDER BY (they_teach_count + i_teach_count) DESC, u.rating_avg DESC, u.id
     LIMIT ? OFFSET ?`,
    [userId, userId, limit, offset],
  );
  if (users.length === 0) return [];

  // Second step: the skill names for just these users (two small queries, not one per user).
  const ids = users.map((u) => u.id);
  const [[teachRows], [learnRows]] = await Promise.all([
    pool.query(THEY_TEACH_ME_SQL, [ids, userId]),
    pool.query(I_TEACH_THEM_SQL, [ids, userId]),
  ]);
  const theyTeachMe = groupByUser(teachRows, (r) => ({ skillId: r.skill_id, name: r.name, level: r.level }));
  const iTeachThem = groupByUser(learnRows, (r) => ({ skillId: r.skill_id, name: r.name }));

  return users.map((u) => ({
    id: u.id,
    name: u.name,
    avatarUrl: u.avatar_url,
    city: u.city,
    learningMode: u.learning_mode,
    ratingAvg: Number(u.rating_avg),
    ratingCount: u.rating_count,
    theyTeachMe: theyTeachMe.get(u.id) || [],
    iTeachThem: iTeachThem.get(u.id) || [],
    score: Number(u.they_teach_count) + Number(u.i_teach_count),
  }));
}

async function countMutualMatches(userId) {
  const [rows] = await pool.query(`SELECT COUNT(*) AS total FROM (${MATCHES_SQL}) AS m`, [userId, userId]);
  return Number(rows[0].total);
}

module.exports = { findMutualMatches, countMutualMatches };
