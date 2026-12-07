// In-memory stand-in for src/repositories/rating.repository.js. recomputeUserRating writes the
// average into the fake users, like the SQL does (rounded to 2 decimals).
const users = require('./fakeUserRepository');

let rows = [];
let nextId = 1;

function toRating(row) {
  if (!row) return null;
  const rater = users._all().find((u) => u.id === row.raterId);
  return {
    id: row.id,
    swapId: row.swapId,
    stars: row.stars,
    comment: row.comment,
    createdAt: row.createdAt,
    rater: { id: rater.id, name: rater.name, avatarUrl: rater.avatarUrl },
  };
}

module.exports = {
  async findById(id) {
    return toRating(rows.find((r) => r.id === Number(id)));
  },

  async lockUser() {},

  async create({ swapId, raterId, rateeId, stars, comment }) {
    if (rows.some((r) => r.swapId === swapId && r.raterId === raterId)) {
      throw Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' });
    }
    const row = { id: nextId++, swapId, raterId, rateeId, stars, comment: comment ?? null, createdAt: new Date() };
    rows.push(row);
    return row.id;
  },

  async recomputeUserRating(userId) {
    const mine = rows.filter((r) => r.rateeId === userId);
    const avg = mine.length ? Math.round((mine.reduce((sum, r) => sum + r.stars, 0) / mine.length) * 100) / 100 : 0;
    Object.assign(users._all().find((u) => u.id === userId), { ratingAvg: avg, ratingCount: mine.length });
  },

  async listForUser({ rateeId, limit, offset }) {
    const mine = rows.filter((r) => r.rateeId === rateeId).sort((a, b) => b.id - a.id);
    return { rows: mine.slice(offset, offset + limit).map(toRating), total: mine.length };
  },

  // Test helpers
  _reset() {
    rows = [];
    nextId = 1;
  },
  _byRater(swapId, raterId) {
    return rows.find((r) => r.swapId === swapId && r.raterId === raterId) || null;
  },
};
