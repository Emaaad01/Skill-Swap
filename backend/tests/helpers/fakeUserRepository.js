// In-memory stand-in for src/repositories/user.repository.js, with the same functions and
// return shapes, so auth tests run without MySQL. Swap for the real test DB once
// database/schema.sql exists (design doc section 16).
let rows = [];
let nextId = 1;

function toUser(row) {
  if (!row) return null;
  const { passwordHash, ...user } = row; // never return the hash, like the real repository
  return { ...user };
}

module.exports = {
  async findById(id) {
    return toUser(rows.find((r) => r.id === Number(id)));
  },

  async findCredentialsByEmail(email) {
    const row = rows.find((r) => r.email === email);
    return row ? { id: row.id, passwordHash: row.passwordHash, status: row.status } : null;
  },

  async create({ name, email, passwordHash, role = 'user' }) {
    if (rows.some((r) => r.email === email)) {
      throw Object.assign(new Error(`Duplicate entry '${email}'`), { code: 'ER_DUP_ENTRY' });
    }
    const row = {
      id: nextId++,
      name,
      email,
      passwordHash,
      role,
      status: 'active',
      bio: null,
      city: null,
      learningMode: 'both',
      avatarUrl: null,
      ratingAvg: 0,
      ratingCount: 0,
      createdAt: new Date(),
    };
    rows.push(row);
    return row.id;
  },

  async upsertAdmin() {
    throw new Error('not used in tests');
  },

  // Test helpers
  _reset() {
    rows = [];
    nextId = 1;
  },
  _update(email, changes) {
    Object.assign(rows.find((r) => r.email === email), changes);
  },
};
