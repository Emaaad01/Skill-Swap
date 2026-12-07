// SQL for user_skills: which skills a user offers (can teach) or wants (to learn).
const { pool } = require('../config/db');

const USER_SKILL_SELECT = `
  SELECT us.id, us.user_id, us.type, us.level, us.description, us.created_at,
         s.id AS skill_id, s.name AS skill_name, s.status AS skill_status,
         s.rejection_reason AS skill_rejection_reason,
         c.id AS category_id, c.name AS category_name
  FROM user_skills us
  JOIN skills s ON s.id = us.skill_id
  LEFT JOIN categories c ON c.id = s.category_id`;

function toUserSkill(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    level: row.level,
    description: row.description,
    createdAt: row.created_at,
    skill: {
      id: row.skill_id,
      name: row.skill_name,
      status: row.skill_status,
      rejectionReason: row.skill_rejection_reason,
      category: row.category_id ? { id: row.category_id, name: row.category_name } : null,
    },
  };
}

/** All of a user's skills, any status (the owner sees pending ones too). Newest first. */
async function listByUser(userId) {
  const [rows] = await pool.query(
    `${USER_SKILL_SELECT} WHERE us.user_id = ? ORDER BY us.created_at DESC, us.id DESC`,
    [userId],
  );
  return rows.map(toUserSkill);
}

async function findById(id) {
  const [rows] = await pool.query(`${USER_SKILL_SELECT} WHERE us.id = ?`, [id]);
  return toUserSkill(rows[0]);
}

/** The types ('offer' / 'want') under which the user already listed this skill. */
async function findTypes(userId, skillId) {
  const [rows] = await pool.query('SELECT type FROM user_skills WHERE user_id = ? AND skill_id = ?', [userId, skillId]);
  return rows.map((row) => row.type);
}

/** Does the user offer (can teach) this skill, and is the skill approved? */
async function hasApprovedOffer(userId, skillId) {
  const [rows] = await pool.query(
    `SELECT 1 FROM user_skills us
     JOIN skills s ON s.id = us.skill_id AND s.status = 'approved'
     WHERE us.user_id = ? AND us.skill_id = ? AND us.type = 'offer'
     LIMIT 1`,
    [userId, skillId],
  );
  return rows.length > 0;
}

/** Returns the new id; UNIQUE(user_id, skill_id, type) throws 'ER_DUP_ENTRY' on a duplicate. */
async function create({ userId, skillId, type, level, description }) {
  const [result] = await pool.query(
    'INSERT INTO user_skills (user_id, skill_id, type, level, description) VALUES (?, ?, ?, ?, ?)',
    [userId, skillId, type, level ?? null, description ?? null],
  );
  return result.insertId;
}

const UPDATABLE = { level: 'level', description: 'description' };

async function update(id, fields) {
  const keys = Object.keys(fields).filter((key) => key in UPDATABLE);
  if (keys.length === 0) return;
  const setClause = keys.map((key) => `${UPDATABLE[key]} = ?`).join(', ');
  await pool.query(`UPDATE user_skills SET ${setClause} WHERE id = ?`, [...keys.map((key) => fields[key]), id]);
}

async function remove(id) {
  await pool.query('DELETE FROM user_skills WHERE id = ?', [id]);
}

module.exports = { listByUser, findById, findTypes, hasApprovedOffer, create, update, remove };
