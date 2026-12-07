// In-memory stand-in for src/repositories/user.repository.js, with the same functions and
// return shapes, so tests run without MySQL. Swap for the real test DB once
// database/schema.sql exists (design doc section 16).
let rows = [];
let nextId = 1;

function toUser(row) {
  if (!row) return null;
  // never return the hash or the Cloudinary id, like the real repository
  const { passwordHash, avatarPublicId, ...user } = row;
  return { ...user };
}

function byId(id) {
  return rows.find((r) => r.id === Number(id));
}

module.exports = {
  async findById(id) {
    return toUser(byId(id));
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
      avatarPublicId: null,
      ratingAvg: 0,
      ratingCount: 0,
      createdAt: new Date(),
    };
    rows.push(row);
    return row.id;
  },

  async updateProfile(id, fields) {
    const allowed = ['name', 'bio', 'city', 'learningMode'];
    for (const key of Object.keys(fields)) {
      if (allowed.includes(key)) byId(id)[key] = fields[key];
    }
  },

  async findPasswordHashById(id) {
    return byId(id)?.passwordHash ?? null;
  },

  async updatePasswordHash(id, passwordHash) {
    byId(id).passwordHash = passwordHash;
  },

  async findAvatarPublicId(id) {
    return byId(id)?.avatarPublicId ?? null;
  },

  async setAvatar(id, { url, publicId }) {
    Object.assign(byId(id), { avatarUrl: url, avatarPublicId: publicId });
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
  _row(email) {
    return rows.find((r) => r.email === email);
  },
  _all() {
    return rows;
  },
};
