// SQL for the admin dashboard (design doc D18; shapes in docs/handoff-frontend.md "Admin").
// Kept in one file because these queries are only ever used by admin.service.
const { pool } = require('../config/db');
const { escapeLike } = require('../utils/sql');

// ---------------------------------------------------------------- stats

async function getStats() {
  const [rows] = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM users WHERE status = 'suspended') AS suspended_users,
      (SELECT COUNT(*) FROM swap_requests WHERE status = 'accepted') AS active_swaps,
      (SELECT COUNT(*) FROM swap_requests WHERE status = 'completed') AS completed_swaps,
      (SELECT COUNT(*) FROM skills WHERE status = 'pending') AS pending_skills,
      (SELECT COUNT(*) FROM reports WHERE status = 'open') AS open_reports`);
  const r = rows[0];
  return {
    users: Number(r.users),
    suspendedUsers: Number(r.suspended_users),
    activeSwaps: Number(r.active_swaps),
    completedSwaps: Number(r.completed_swaps),
    pendingSkills: Number(r.pending_skills),
    openReports: Number(r.open_reports),
  };
}

// ---------------------------------------------------------------- categories

const CATEGORY_SELECT = `
  SELECT c.id, c.name, (SELECT COUNT(*) FROM skills s WHERE s.category_id = c.id) AS skill_count
  FROM categories c`;

const toCategory = (row) => (row ? { id: row.id, name: row.name, skillCount: Number(row.skill_count) } : null);

async function listCategories() {
  const [rows] = await pool.query(`${CATEGORY_SELECT} ORDER BY c.name`);
  return rows.map(toCategory);
}

async function findCategory(id) {
  const [rows] = await pool.query(`${CATEGORY_SELECT} WHERE c.id = ?`, [id]);
  return toCategory(rows[0]);
}

/** UNIQUE(name) throws 'ER_DUP_ENTRY' for a duplicate. */
async function createCategory(name) {
  const [result] = await pool.query('INSERT INTO categories (name) VALUES (?)', [name]);
  return result.insertId;
}

async function renameCategory(id, name) {
  await pool.query('UPDATE categories SET name = ? WHERE id = ?', [name, id]);
}

async function deleteCategory(id) {
  await pool.query('DELETE FROM categories WHERE id = ?', [id]);
}

// ---------------------------------------------------------------- skills

const SKILL_SELECT = `
  SELECT s.id, s.name, s.status, s.moderation_source, s.rejection_reason, s.created_at,
         c.id AS category_id, c.name AS category_name,
         u.id AS creator_id, u.name AS creator_name,
         (SELECT COUNT(*) FROM user_skills us WHERE us.skill_id = s.id) AS usage_count
  FROM skills s
  LEFT JOIN categories c ON c.id = s.category_id
  LEFT JOIN users u ON u.id = s.created_by`;

function toAdminSkill(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    moderationSource: row.moderation_source,
    rejectionReason: row.rejection_reason,
    category: row.category_id ? { id: row.category_id, name: row.category_name } : null,
    createdBy: row.creator_id ? { id: row.creator_id, name: row.creator_name } : null,
    usageCount: Number(row.usage_count),
    createdAt: row.created_at,
  };
}

/** Pending skills: oldest first (a review queue). Everything else: newest first. */
async function listSkills({ status, qNormalized, categoryId, limit, offset }) {
  const where = [];
  const params = [];
  if (status) {
    where.push('s.status = ?');
    params.push(status);
  }
  if (qNormalized) {
    where.push('s.name_normalized LIKE ?');
    params.push(`%${escapeLike(qNormalized)}%`);
  }
  if (categoryId) {
    where.push('s.category_id = ?');
    params.push(categoryId);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const order = status === 'pending' ? 's.created_at ASC, s.id ASC' : 's.created_at DESC, s.id DESC';

  const [[rows], [countRows]] = await Promise.all([
    pool.query(`${SKILL_SELECT} ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`, [...params, limit, offset]),
    pool.query(`SELECT COUNT(*) AS total FROM skills s ${whereSql}`, params),
  ]);
  return { rows: rows.map(toAdminSkill), total: Number(countRows[0].total) };
}

async function findSkill(id) {
  const [rows] = await pool.query(`${SKILL_SELECT} WHERE s.id = ?`, [id]);
  return toAdminSkill(rows[0]);
}

/** An admin-made catalog skill: approved right away. UNIQUE(name_normalized) → 'ER_DUP_ENTRY'. */
async function createSkill({ name, nameNormalized, categoryId, adminId }) {
  const [result] = await pool.query(
    `INSERT INTO skills (name, name_normalized, category_id, status, moderation_source, created_by, reviewed_by, reviewed_at)
     VALUES (?, ?, ?, 'approved', 'admin', ?, ?, CURRENT_TIMESTAMP)`,
    [name, nameNormalized, categoryId ?? null, adminId, adminId],
  );
  return result.insertId;
}

// API field → column. Only these can change; values always go through placeholders.
const SKILL_COLUMNS = {
  name: 'name',
  nameNormalized: 'name_normalized',
  categoryId: 'category_id',
  status: 'status',
  moderationSource: 'moderation_source',
  rejectionReason: 'rejection_reason',
  reviewedBy: 'reviewed_by',
};

/** Updates the given fields; sets reviewed_at = now when reviewedBy is given. */
async function updateSkill(id, fields) {
  const keys = Object.keys(fields).filter((key) => key in SKILL_COLUMNS);
  if (keys.length === 0) return;
  const sets = keys.map((key) => `${SKILL_COLUMNS[key]} = ?`);
  if ('reviewedBy' in fields) sets.push('reviewed_at = CURRENT_TIMESTAMP');
  await pool.query(`UPDATE skills SET ${sets.join(', ')} WHERE id = ?`, [...keys.map((key) => fields[key]), id]);
}

/** Is the skill referenced anywhere (someone's list or any swap)? Then it can't be deleted. */
async function isSkillInUse(id) {
  const [rows] = await pool.query(
    `SELECT
       EXISTS(SELECT 1 FROM user_skills WHERE skill_id = ?) AS in_lists,
       EXISTS(SELECT 1 FROM swap_requests WHERE offered_skill_id = ? OR requested_skill_id = ?) AS in_swaps`,
    [id, id, id],
  );
  return Boolean(Number(rows[0].in_lists)) || Boolean(Number(rows[0].in_swaps));
}

async function deleteSkill(id) {
  await pool.query('DELETE FROM skills WHERE id = ?', [id]);
}

// ---------------------------------------------------------------- users

const USER_SELECT = 'SELECT id, name, email, role, status, city, rating_avg, rating_count, created_at FROM users';

function toAdminUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
    city: row.city,
    ratingAvg: Number(row.rating_avg),
    ratingCount: row.rating_count,
    createdAt: row.created_at,
  };
}

/** Search by name or email; newest accounts first. */
async function listUsers({ q, status, limit, offset }) {
  const where = [];
  const params = [];
  if (q) {
    where.push('(name LIKE ? OR email LIKE ?)');
    params.push(`%${escapeLike(q)}%`, `%${escapeLike(q)}%`);
  }
  if (status) {
    where.push('status = ?');
    params.push(status);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [[rows], [countRows]] = await Promise.all([
    pool.query(`${USER_SELECT} ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]),
    pool.query(`SELECT COUNT(*) AS total FROM users ${whereSql}`, params),
  ]);
  return { rows: rows.map(toAdminUser), total: Number(countRows[0].total) };
}

async function findUser(id) {
  const [rows] = await pool.query(`${USER_SELECT} WHERE id = ?`, [id]);
  return toAdminUser(rows[0]);
}

async function setUserStatus(id, status) {
  await pool.query('UPDATE users SET status = ? WHERE id = ?', [status, id]);
}

// ---------------------------------------------------------------- reports

const REPORT_SELECT = `
  SELECT r.id, r.status, r.reason, r.created_at, r.resolved_at,
         rp.id AS reporter_id, rp.name AS reporter_name,
         ru.id AS reported_id, ru.name AS reported_name, ru.status AS reported_status,
         m.id AS message_id, m.swap_id AS message_swap_id, m.body AS message_body
  FROM reports r
  JOIN users rp ON rp.id = r.reporter_id
  JOIN users ru ON ru.id = r.reported_user_id
  LEFT JOIN messages m ON m.id = r.message_id`;

function toAdminReport(row) {
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    reason: row.reason,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
    reporter: { id: row.reporter_id, name: row.reporter_name },
    reportedUser: { id: row.reported_id, name: row.reported_name, status: row.reported_status },
    message: row.message_id ? { id: row.message_id, swapId: row.message_swap_id, body: row.message_body } : null,
  };
}

async function listReports({ status, limit, offset }) {
  const whereSql = status ? 'WHERE r.status = ?' : '';
  const params = status ? [status] : [];
  const [[rows], [countRows]] = await Promise.all([
    pool.query(`${REPORT_SELECT} ${whereSql} ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]),
    pool.query(`SELECT COUNT(*) AS total FROM reports r ${whereSql}`, params),
  ]);
  return { rows: rows.map(toAdminReport), total: Number(countRows[0].total) };
}

async function findReport(id) {
  const [rows] = await pool.query(`${REPORT_SELECT} WHERE r.id = ?`, [id]);
  return toAdminReport(rows[0]);
}

/** open → resolved / dismissed. Returns true if it changed (false if it was already closed). */
async function closeReport(id, status, adminId) {
  const [result] = await pool.query(
    `UPDATE reports SET status = ?, resolved_by = ?, resolved_at = CURRENT_TIMESTAMP
     WHERE id = ? AND status = 'open'`,
    [status, adminId, id],
  );
  return result.affectedRows === 1;
}

module.exports = {
  getStats,
  listCategories,
  findCategory,
  createCategory,
  renameCategory,
  deleteCategory,
  listSkills,
  findSkill,
  createSkill,
  updateSkill,
  isSkillInUse,
  deleteSkill,
  listUsers,
  findUser,
  setUserStatus,
  listReports,
  findReport,
  closeReport,
};
