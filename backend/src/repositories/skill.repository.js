// SQL for the skills table: the catalog AND the moderation cache (one row per normalized name).
const { pool } = require('../config/db');
const { escapeLike } = require('../utils/sql');

const SKILL_SELECT = `
  SELECT s.id, s.name, s.status, s.rejection_reason, c.id AS category_id, c.name AS category_name
  FROM skills s
  LEFT JOIN categories c ON c.id = s.category_id`;

function toSkill(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    rejectionReason: row.rejection_reason,
    category: row.category_id ? { id: row.category_id, name: row.category_name } : null,
  };
}

/**
 * Autocomplete: approved skills whose normalized name contains `qNormalized`,
 * names that START with it first. Both filters are optional.
 */
async function searchApproved({ qNormalized, categoryId, limit }) {
  const where = ["s.status = 'approved'"];
  const params = [];
  let order = 's.name';

  if (qNormalized) {
    where.push('s.name_normalized LIKE ?');
    params.push(`%${escapeLike(qNormalized)}%`);
    order = `(s.name_normalized LIKE ?) DESC, s.name`;
  }
  if (categoryId) {
    where.push('s.category_id = ?');
    params.push(categoryId);
  }
  if (qNormalized) params.push(`${escapeLike(qNormalized)}%`);
  params.push(limit);

  const [rows] = await pool.query(
    `${SKILL_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ?`,
    params,
  );
  return rows.map(toSkill);
}

async function findById(id) {
  const [rows] = await pool.query(`${SKILL_SELECT} WHERE s.id = ?`, [id]);
  return toSkill(rows[0]);
}

async function findByNormalizedName(nameNormalized) {
  const [rows] = await pool.query(`${SKILL_SELECT} WHERE s.name_normalized = ?`, [nameNormalized]);
  return toSkill(rows[0]);
}

/**
 * Inserts a custom skill with its moderation result and returns the new id.
 * A duplicate name_normalized throws 'ER_DUP_ENTRY' (someone added it at the same moment).
 */
async function create({ name, nameNormalized, categoryId, status, moderationSource, rejectionReason, createdBy }) {
  const [result] = await pool.query(
    `INSERT INTO skills (name, name_normalized, category_id, status, moderation_source, rejection_reason, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [name, nameNormalized, categoryId ?? null, status, moderationSource, rejectionReason ?? null, createdBy],
  );
  return result.insertId;
}

module.exports = { searchApproved, findById, findByNormalizedName, create };
