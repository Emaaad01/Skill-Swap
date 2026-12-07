// SQL for chat messages. The auto-increment id doubles as the cursor for "load older / newer".
const { pool } = require('../config/db');

const MESSAGE_SELECT = 'SELECT id, swap_id, sender_id, body, read_at, created_at FROM messages';

function toMessage(row) {
  if (!row) return null;
  return {
    id: row.id,
    swapId: row.swap_id,
    senderId: row.sender_id,
    body: row.body,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

async function create({ swapId, senderId, body }) {
  const [result] = await pool.query('INSERT INTO messages (swap_id, sender_id, body) VALUES (?, ?, ?)', [swapId, senderId, body]);
  return result.insertId;
}

async function findById(id) {
  const [rows] = await pool.query(`${MESSAGE_SELECT} WHERE id = ?`, [id]);
  return toMessage(rows[0]);
}

/**
 * Messages of a swap, always returned OLDEST FIRST (the order a chat shows them).
 * - after:  messages newer than this id (reconnect: "what did I miss?")
 * - before: messages older than this id ("load older" button)
 * - neither: the latest ones
 * Fetches limit + 1 rows to know whether more exist in that direction.
 * @returns {Promise<{ rows: Array, hasMore: boolean }>}
 */
async function listForSwap({ swapId, after, before, limit }) {
  let sql;
  const params = [swapId];
  if (after) {
    sql = `${MESSAGE_SELECT} WHERE swap_id = ? AND id > ? ORDER BY id ASC LIMIT ?`;
    params.push(after);
  } else if (before) {
    sql = `${MESSAGE_SELECT} WHERE swap_id = ? AND id < ? ORDER BY id DESC LIMIT ?`;
    params.push(before);
  } else {
    sql = `${MESSAGE_SELECT} WHERE swap_id = ? ORDER BY id DESC LIMIT ?`;
  }
  params.push(limit + 1);

  const [rows] = await pool.query(sql, params);
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit).map(toMessage);
  return { rows: after ? page : page.reverse(), hasMore };
}

/** Marks the OTHER person's messages up to `upToId` as read. Returns how many changed. */
async function markRead({ swapId, readerId, upToId }) {
  const [result] = await pool.query(
    `UPDATE messages SET read_at = CURRENT_TIMESTAMP
     WHERE swap_id = ? AND id <= ? AND sender_id <> ? AND read_at IS NULL`,
    [swapId, upToId, readerId],
  );
  return result.affectedRows;
}

module.exports = { create, findById, listForSwap, markRead };
