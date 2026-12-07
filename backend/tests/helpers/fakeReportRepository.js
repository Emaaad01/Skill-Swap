// In-memory stand-in for src/repositories/report.repository.js.
let rows = [];
let nextId = 1;

const copy = (row) => (row ? { ...row } : null);

module.exports = {
  async findById(id) {
    return copy(rows.find((r) => r.id === Number(id)));
  },

  async hasOpenDuplicate({ reporterId, reportedUserId, messageId }) {
    return rows.some(
      (r) => r.reporterId === reporterId && r.reportedUserId === reportedUserId && r.status === 'open' &&
        r.messageId === (messageId ?? null),
    );
  },

  async create({ reporterId, reportedUserId, messageId, reason }) {
    const row = { id: nextId++, reporterId, reportedUserId, messageId: messageId ?? null, reason, status: 'open', createdAt: new Date() };
    rows.push(row);
    return row.id;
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
