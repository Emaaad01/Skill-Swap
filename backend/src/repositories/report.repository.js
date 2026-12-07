// SQL for reports (abuse reports about a user, optionally pointing at one chat message).
// Admin listing / resolving comes in P8.
const { pool } = require('../config/db');

function toReport(row) {
  if (!row) return null;
  return {
    id: row.id,
    reporterId: row.reporter_id,
    reportedUserId: row.reported_user_id,
    messageId: row.message_id,
    reason: row.reason,
    status: row.status,
    createdAt: row.created_at,
  };
}

async function findById(id) {
  const [rows] = await pool.query(
    'SELECT id, reporter_id, reported_user_id, message_id, reason, status, created_at FROM reports WHERE id = ?',
    [id],
  );
  return toReport(rows[0]);
}

/** Is there still an OPEN report from this reporter about the same user (and same message)? */
async function hasOpenDuplicate({ reporterId, reportedUserId, messageId }) {
  const [rows] = await pool.query(
    `SELECT 1 FROM reports
     WHERE reporter_id = ? AND reported_user_id = ? AND status = 'open'
       AND message_id <=> ?
     LIMIT 1`,
    [reporterId, reportedUserId, messageId ?? null],
  );
  return rows.length > 0;
}

async function create({ reporterId, reportedUserId, messageId, reason }) {
  const [result] = await pool.query(
    'INSERT INTO reports (reporter_id, reported_user_id, message_id, reason) VALUES (?, ?, ?, ?)',
    [reporterId, reportedUserId, messageId ?? null, reason],
  );
  return result.insertId;
}

module.exports = { findById, hasOpenDuplicate, create };
