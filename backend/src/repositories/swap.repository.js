// SQL for swap_requests. State changes are CONDITIONAL updates ("... WHERE status = 'pending'"):
// if two requests race (accept vs cancel), only one changes a row; the other sees
// affectedRows = 0 and the service answers 409. That keeps every transition atomic.
const { pool } = require('../config/db');

const SWAP_SELECT = `
  SELECT sr.id, sr.status, sr.message, sr.sender_completed, sr.receiver_completed,
         sr.created_at, sr.responded_at, sr.completed_at,
         su.id AS sender_id, su.name AS sender_name, su.avatar_url AS sender_avatar_url,
         ru.id AS receiver_id, ru.name AS receiver_name, ru.avatar_url AS receiver_avatar_url,
         os.id AS offered_skill_id, os.name AS offered_skill_name,
         rs.id AS requested_skill_id, rs.name AS requested_skill_name,
         rbs.stars AS by_sender_stars, rbs.comment AS by_sender_comment,
         rbr.stars AS by_receiver_stars, rbr.comment AS by_receiver_comment
  FROM swap_requests sr
  JOIN users su  ON su.id = sr.sender_id
  JOIN users ru  ON ru.id = sr.receiver_id
  JOIN skills os ON os.id = sr.offered_skill_id
  JOIN skills rs ON rs.id = sr.requested_skill_id
  LEFT JOIN ratings rbs ON rbs.swap_id = sr.id AND rbs.rater_id = sr.sender_id
  LEFT JOIN ratings rbr ON rbr.swap_id = sr.id AND rbr.rater_id = sr.receiver_id`;

function toSwap(row) {
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    message: row.message,
    sender: { id: row.sender_id, name: row.sender_name, avatarUrl: row.sender_avatar_url },
    receiver: { id: row.receiver_id, name: row.receiver_name, avatarUrl: row.receiver_avatar_url },
    offeredSkill: { id: row.offered_skill_id, name: row.offered_skill_name },
    requestedSkill: { id: row.requested_skill_id, name: row.requested_skill_name },
    senderCompleted: Boolean(row.sender_completed),
    receiverCompleted: Boolean(row.receiver_completed),
    createdAt: row.created_at,
    respondedAt: row.responded_at,
    completedAt: row.completed_at,
    // Ratings given at the end (null until that person rates). Internal: swapView turns them
    // into the viewer's `iRated` flag; they are not sent to the browser as is.
    ratingBySender: row.by_sender_stars == null ? null : { stars: row.by_sender_stars, comment: row.by_sender_comment },
    ratingByReceiver: row.by_receiver_stars == null ? null : { stars: row.by_receiver_stars, comment: row.by_receiver_comment },
  };
}

async function findById(id, db = pool) {
  const [rows] = await db.query(`${SWAP_SELECT} WHERE sr.id = ?`, [id]);
  return toSwap(rows[0]);
}

const BOX_FILTER = {
  incoming: { sql: 'sr.receiver_id = ?', params: (userId) => [userId] },
  outgoing: { sql: 'sr.sender_id = ?', params: (userId) => [userId] },
  all: { sql: '(sr.sender_id = ? OR sr.receiver_id = ?)', params: (userId) => [userId, userId] },
};

/** The user's swaps, newest first. @returns {Promise<{ rows: Array, total: number }>} */
async function listForUser({ userId, box, status, limit, offset }) {
  const filter = BOX_FILTER[box] || BOX_FILTER.all;
  const where = [filter.sql];
  const params = filter.params(userId);
  if (status) {
    where.push('sr.status = ?');
    params.push(status);
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;

  const [[rows], [countRows]] = await Promise.all([
    pool.query(`${SWAP_SELECT} ${whereSql} ORDER BY sr.created_at DESC, sr.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]),
    pool.query(`SELECT COUNT(*) AS total FROM swap_requests sr ${whereSql}`, params),
  ]);
  return { rows: rows.map(toSwap), total: Number(countRows[0].total) };
}

/**
 * Locks both users' rows until the transaction ends, so two "send request" calls for the same
 * pair run one after the other (the "one pending request per pair" check can't be raced).
 * Always locks in id order to avoid deadlocks.
 */
async function lockUsers(userIds, conn) {
  await conn.query('SELECT id FROM users WHERE id IN (?) ORDER BY id FOR UPDATE', [userIds]);
}

/** Is there a pending request between these two users, in either direction? */
async function hasPendingBetween(userA, userB, db = pool) {
  const [rows] = await db.query(
    `SELECT 1 FROM swap_requests
     WHERE status = 'pending'
       AND ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))
     LIMIT 1`,
    [userA, userB, userB, userA],
  );
  return rows.length > 0;
}

async function create({ senderId, receiverId, offeredSkillId, requestedSkillId, message }, db = pool) {
  const [result] = await db.query(
    `INSERT INTO swap_requests (sender_id, receiver_id, offered_skill_id, requested_skill_id, message)
     VALUES (?, ?, ?, ?, ?)`,
    [senderId, receiverId, offeredSkillId, requestedSkillId, message ?? null],
  );
  return result.insertId;
}

/** pending → accepted / rejected / cancelled. Returns true if the row changed. */
async function respond(id, toStatus) {
  const [result] = await pool.query(
    `UPDATE swap_requests SET status = ?, responded_at = CURRENT_TIMESTAMP
     WHERE id = ? AND status = 'pending'`,
    [toStatus, id],
  );
  return result.affectedRows === 1;
}

const COMPLETED_FLAG = { sender: 'sender_completed', receiver: 'receiver_completed' };

/** Sets the party's "we're done" flag on an accepted swap. Returns true if it changed. */
async function markCompleted(id, role) {
  const column = COMPLETED_FLAG[role]; // from a fixed map, never from the request
  const [result] = await pool.query(
    `UPDATE swap_requests SET ${column} = TRUE
     WHERE id = ? AND status = 'accepted' AND ${column} = FALSE`,
    [id],
  );
  return result.affectedRows === 1;
}

/** accepted → completed, only once BOTH flags are set. Returns true if it changed. */
async function completeIfBothConfirmed(id) {
  const [result] = await pool.query(
    `UPDATE swap_requests SET status = 'completed', completed_at = CURRENT_TIMESTAMP
     WHERE id = ? AND status = 'accepted' AND sender_completed = TRUE AND receiver_completed = TRUE`,
    [id],
  );
  return result.affectedRows === 1;
}

module.exports = {
  findById,
  listForUser,
  lockUsers,
  hasPendingBetween,
  create,
  respond,
  markCompleted,
  completeIfBothConfirmed,
};
