// In-memory stand-in for src/repositories/swap.repository.js (same functions, same return shapes,
// same conditional-update behaviour), so swap tests run without MySQL.
const users = require('./fakeUserRepository');
const { db } = require('./fakeSkillRepositories');
const ratings = require('./fakeRatingRepository');

let rows = [];
let nextId = 1;

function person(id) {
  const u = users._all().find((x) => x.id === id);
  return { id: u.id, name: u.name, avatarUrl: u.avatarUrl };
}

function skill(id) {
  const s = db.skills.find((x) => x.id === id);
  return { id: s.id, name: s.name };
}

function toSwap(row) {
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    message: row.message,
    sender: person(row.senderId),
    receiver: person(row.receiverId),
    offeredSkill: skill(row.offeredSkillId),
    requestedSkill: skill(row.requestedSkillId),
    senderCompleted: row.senderCompleted,
    receiverCompleted: row.receiverCompleted,
    createdAt: row.createdAt,
    respondedAt: row.respondedAt,
    completedAt: row.completedAt,
    ratingBySender: ratingBy(row.id, row.senderId),
    ratingByReceiver: ratingBy(row.id, row.receiverId),
  };
}

function ratingBy(swapId, raterId) {
  const r = ratings._byRater(swapId, raterId);
  return r ? { stars: r.stars, comment: r.comment } : null;
}

const byId = (id) => rows.find((r) => r.id === Number(id));

module.exports = {
  async findById(id) {
    return toSwap(byId(id));
  },

  async listForUser({ userId, box, status, limit, offset }) {
    const matches = rows
      .filter((r) => {
        if (box === 'incoming') return r.receiverId === userId;
        if (box === 'outgoing') return r.senderId === userId;
        return r.senderId === userId || r.receiverId === userId;
      })
      .filter((r) => !status || r.status === status)
      .sort((a, b) => b.id - a.id);
    return { rows: matches.slice(offset, offset + limit).map(toSwap), total: matches.length };
  },

  async lockUsers() {},

  async hasPendingBetween(a, b) {
    return rows.some(
      (r) => r.status === 'pending' && ((r.senderId === a && r.receiverId === b) || (r.senderId === b && r.receiverId === a)),
    );
  },

  async create({ senderId, receiverId, offeredSkillId, requestedSkillId, message }) {
    const row = {
      id: nextId++,
      senderId,
      receiverId,
      offeredSkillId,
      requestedSkillId,
      message: message ?? null,
      status: 'pending',
      senderCompleted: false,
      receiverCompleted: false,
      createdAt: new Date(),
      respondedAt: null,
      completedAt: null,
    };
    rows.push(row);
    return row.id;
  },

  async respond(id, toStatus) {
    const row = byId(id);
    if (!row || row.status !== 'pending') return false;
    Object.assign(row, { status: toStatus, respondedAt: new Date() });
    return true;
  },

  async markCompleted(id, role) {
    const row = byId(id);
    const flag = role === 'sender' ? 'senderCompleted' : 'receiverCompleted';
    if (!row || row.status !== 'accepted' || row[flag]) return false;
    row[flag] = true;
    return true;
  },

  async completeIfBothConfirmed(id) {
    const row = byId(id);
    if (!row || row.status !== 'accepted' || !row.senderCompleted || !row.receiverCompleted) return false;
    Object.assign(row, { status: 'completed', completedAt: new Date() });
    return true;
  },

  // Test helpers
  _reset() {
    rows = [];
    nextId = 1;
  },
  _row(id) {
    return byId(id);
  },
  _all() {
    return rows;
  },
};
