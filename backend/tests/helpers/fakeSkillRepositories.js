// In-memory stand-ins for category / skill / userSkill repositories (same functions and return
// shapes as src/repositories/*), so skill tests run without MySQL.
const { normalize } = require('../../src/moderation/normalize');

const db = { categories: [], skills: [], userSkills: [], nextId: 1 };

function categoryOf(categoryId) {
  const c = db.categories.find((x) => x.id === categoryId);
  return c ? { id: c.id, name: c.name } : null;
}

function toSkill(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    rejectionReason: row.rejectionReason,
    category: categoryOf(row.categoryId),
  };
}

function toUserSkill(row) {
  if (!row) return null;
  const skill = db.skills.find((s) => s.id === row.skillId);
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    level: row.level,
    description: row.description,
    createdAt: row.createdAt,
    skill: toSkill(skill),
  };
}

const dupError = () => Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' });

const categoryRepository = {
  async findAll() {
    return [...db.categories].sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name }) => ({ id, name }));
  },
  async findById(id) {
    return categoryOf(Number(id));
  },
};

const skillRepository = {
  async searchApproved({ qNormalized, categoryId, limit }) {
    return db.skills
      .filter((s) => s.status === 'approved')
      .filter((s) => !qNormalized || s.nameNormalized.includes(qNormalized))
      .filter((s) => !categoryId || s.categoryId === categoryId)
      .sort((a, b) => {
        const aStarts = qNormalized && a.nameNormalized.startsWith(qNormalized) ? 0 : 1;
        const bStarts = qNormalized && b.nameNormalized.startsWith(qNormalized) ? 0 : 1;
        return aStarts - bStarts || a.name.localeCompare(b.name);
      })
      .slice(0, limit)
      .map(toSkill);
  },
  async findById(id) {
    return toSkill(db.skills.find((s) => s.id === Number(id)));
  },
  async findByNormalizedName(nameNormalized) {
    return toSkill(db.skills.find((s) => s.nameNormalized === nameNormalized));
  },
  async create(fields) {
    if (db.skills.some((s) => s.nameNormalized === fields.nameNormalized)) throw dupError();
    const row = { id: db.nextId++, categoryId: null, rejectionReason: null, ...fields };
    db.skills.push(row);
    return row.id;
  },
};

const userSkillRepository = {
  async listByUser(userId) {
    return db.userSkills.filter((us) => us.userId === userId).reverse().map(toUserSkill);
  },
  async findById(id) {
    return toUserSkill(db.userSkills.find((us) => us.id === Number(id)));
  },
  async hasApprovedOffer(userId, skillId) {
    return db.userSkills.some(
      (us) => us.userId === userId && us.skillId === skillId && us.type === 'offer' &&
        db.skills.find((s) => s.id === skillId)?.status === 'approved',
    );
  },
  async findTypes(userId, skillId) {
    return db.userSkills.filter((us) => us.userId === userId && us.skillId === skillId).map((us) => us.type);
  },
  async create({ userId, skillId, type, level, description }) {
    if (db.userSkills.some((us) => us.userId === userId && us.skillId === skillId && us.type === type)) throw dupError();
    const row = { id: db.nextId++, userId, skillId, type, level: level ?? null, description: description ?? null, createdAt: new Date() };
    db.userSkills.push(row);
    return row.id;
  },
  async update(id, fields) {
    const row = db.userSkills.find((us) => us.id === Number(id));
    for (const key of ['level', 'description']) if (key in fields) row[key] = fields[key];
  },
  async remove(id) {
    db.userSkills = db.userSkills.filter((us) => us.id !== Number(id));
  },
};

// Test helpers
function reset() {
  db.categories = [];
  db.skills = [];
  db.userSkills = [];
  db.nextId = 1000;
}

function addCategory(name) {
  const row = { id: db.nextId++, name };
  db.categories.push(row);
  return row.id;
}

/** Adds a catalog skill, like seed.sql would (approved, source 'seed'). */
function addSkill(name, { categoryId = null, status = 'approved', rejectionReason = null } = {}) {
  const row = { id: db.nextId++, name, nameNormalized: normalize(name), categoryId, status, moderationSource: 'seed', rejectionReason, createdBy: null };
  db.skills.push(row);
  return row.id;
}

function skillRow(name) {
  return db.skills.find((s) => s.nameNormalized === normalize(name));
}

/** Lists a skill for a user directly (bypasses the API, e.g. to attach a pending skill). */
function addUserSkill(userId, skillId, type, level = null) {
  const row = { id: db.nextId++, userId, skillId, type, level, description: null, createdAt: new Date() };
  db.userSkills.push(row);
  return row.id;
}

module.exports = {
  categoryRepository,
  skillRepository,
  userSkillRepository,
  helpers: { reset, addCategory, addSkill, skillRow, addUserSkill },
  db, // read by fakeDiscoveryRepositories
};
