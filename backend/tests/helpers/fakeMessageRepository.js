// In-memory stand-in for src/repositories/message.repository.js (same functions, same shapes).
let rows = [];
let nextId = 1;

const copy = (row) => (row ? { ...row } : null);

module.exports = {
  async create({ swapId, senderId, body }) {
    const row = { id: nextId++, swapId, senderId, body, readAt: null, createdAt: new Date() };
    rows.push(row);
    return row.id;
  },

  async findById(id) {
    return copy(rows.find((r) => r.id === Number(id)));
  },

  async listForSwap({ swapId, after, before, limit }) {
    let list = rows.filter((r) => r.swapId === swapId);
    if (after) list = list.filter((r) => r.id > after).sort((a, b) => a.id - b.id);
    else if (before) list = list.filter((r) => r.id < before).sort((a, b) => b.id - a.id);
    else list = list.sort((a, b) => b.id - a.id);

    const hasMore = list.length > limit;
    const page = list.slice(0, limit).map(copy);
    return { rows: after ? page : page.reverse(), hasMore };
  },

  async markRead({ swapId, readerId, upToId }) {
    let changed = 0;
    for (const r of rows) {
      if (r.swapId === swapId && r.id <= upToId && r.senderId !== readerId && !r.readAt) {
        r.readAt = new Date();
        changed += 1;
      }
    }
    return changed;
  },

  // Test helpers
  _reset() {
    rows = [];
    nextId = 1;
  },
  _all() {
    return rows;
  },
};
