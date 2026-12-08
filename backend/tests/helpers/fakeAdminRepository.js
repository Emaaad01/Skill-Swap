// In-memory stand-in for src/repositories/admin.repository.js, reading the same fake stores the
// other fakes use (users, skills, swaps, reports, messages). Same functions, same shapes.
const users = require('./fakeUserRepository');
const { db } = require('./fakeSkillRepositories');
const swaps = require('./fakeSwapRepository');
const reports = require('./fakeReportRepository');
const messages = require('./fakeMessageRepository');

const dupError = () => Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' });
const page = (list, limit, offset) => ({ rows: list.slice(offset, offset + limit), total: list.length });
const userById = (id) => users._all().find((u) => u.id === id);

// ---------------------------------------------------------------- categories

function toCategory(c) {
  if (!c) return null;
  return { id: c.id, name: c.name, skillCount: db.skills.filter((s) => s.categoryId === c.id).length };
}

// ---------------------------------------------------------------- skills

function toAdminSkill(s) {
  if (!s) return null;
  const category = db.categories.find((c) => c.id === s.categoryId);
  const creator = s.createdBy ? userById(s.createdBy) : null;
  return {
    id: s.id,
    name: s.name,
    status: s.status,
    moderationSource: s.moderationSource ?? null,
    rejectionReason: s.rejectionReason ?? null,
    category: category ? { id: category.id, name: category.name } : null,
    createdBy: creator ? { id: creator.id, name: creator.name } : null,
    usageCount: db.userSkills.filter((us) => us.skillId === s.id).length,
    createdAt: s.createdAt ?? null,
  };
}

// ---------------------------------------------------------------- users / reports

function toAdminUser(u) {
  if (!u) return null;
  const { id, name, email, role, status, city, ratingAvg, ratingCount, createdAt } = u;
  return { id, name, email, role, status, city, ratingAvg, ratingCount, createdAt };
}

function toAdminReport(r) {
  if (!r) return null;
  const reporter = userById(r.reporterId);
  const reported = userById(r.reportedUserId);
  const message = r.messageId ? messages._all().find((m) => m.id === r.messageId) : null;
  return {
    id: r.id,
    status: r.status,
    reason: r.reason,
    createdAt: r.createdAt,
    resolvedAt: r.resolvedAt ?? null,
    reporter: { id: reporter.id, name: reporter.name },
    reportedUser: { id: reported.id, name: reported.name, status: reported.status },
    message: message ? { id: message.id, swapId: message.swapId, body: message.body } : null,
  };
}

module.exports = {
  async getStats() {
    const all = users._all();
    const swapRows = swaps._all();
    return {
      users: all.length,
      suspendedUsers: all.filter((u) => u.status === 'suspended').length,
      activeSwaps: swapRows.filter((s) => s.status === 'accepted').length,
      completedSwaps: swapRows.filter((s) => s.status === 'completed').length,
      pendingSkills: db.skills.filter((s) => s.status === 'pending').length,
      openReports: reports._all().filter((r) => r.status === 'open').length,
    };
  },

  async listCategories() {
    return [...db.categories].sort((a, b) => a.name.localeCompare(b.name)).map(toCategory);
  },
  async findCategory(id) {
    return toCategory(db.categories.find((c) => c.id === Number(id)));
  },
  async createCategory(name) {
    if (db.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) throw dupError();
    const row = { id: db.nextId++, name };
    db.categories.push(row);
    return row.id;
  },
  async renameCategory(id, name) {
    if (db.categories.some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) throw dupError();
    db.categories.find((c) => c.id === id).name = name;
  },
  async deleteCategory(id) {
    db.categories = db.categories.filter((c) => c.id !== id);
  },

  async listSkills({ status, qNormalized, categoryId, limit, offset }) {
    const list = db.skills
      .filter((s) => !status || s.status === status)
      .filter((s) => !qNormalized || s.nameNormalized.includes(qNormalized))
      .filter((s) => !categoryId || s.categoryId === categoryId)
      .sort((a, b) => (status === 'pending' ? a.id - b.id : b.id - a.id));
    const result = page(list, limit, offset);
    return { rows: result.rows.map(toAdminSkill), total: result.total };
  },
  async findSkill(id) {
    return toAdminSkill(db.skills.find((s) => s.id === Number(id)));
  },
  async createSkill({ name, nameNormalized, categoryId, adminId }) {
    if (db.skills.some((s) => s.nameNormalized === nameNormalized)) throw dupError();
    const row = {
      id: db.nextId++, name, nameNormalized, categoryId: categoryId ?? null, status: 'approved',
      moderationSource: 'admin', rejectionReason: null, createdBy: adminId, reviewedBy: adminId, createdAt: new Date(),
    };
    db.skills.push(row);
    return row.id;
  },
  async updateSkill(id, fields) {
    const row = db.skills.find((s) => s.id === id);
    if (fields.nameNormalized && db.skills.some((s) => s.id !== id && s.nameNormalized === fields.nameNormalized)) throw dupError();
    for (const key of ['name', 'nameNormalized', 'categoryId', 'status', 'moderationSource', 'rejectionReason', 'reviewedBy']) {
      if (key in fields) row[key] = fields[key];
    }
    if ('reviewedBy' in fields) row.reviewedAt = new Date();
  },
  async isSkillInUse(id) {
    return db.userSkills.some((us) => us.skillId === id) ||
      swaps._all().some((s) => s.offeredSkillId === id || s.requestedSkillId === id);
  },
  async deleteSkill(id) {
    db.skills = db.skills.filter((s) => s.id !== id);
  },

  async listUsers({ q, status, limit, offset }) {
    const needle = q ? q.toLowerCase() : '';
    const list = users
      ._all()
      .filter((u) => !needle || u.name.toLowerCase().includes(needle) || u.email.includes(needle))
      .filter((u) => !status || u.status === status)
      .sort((a, b) => b.id - a.id);
    const result = page(list, limit, offset);
    return { rows: result.rows.map(toAdminUser), total: result.total };
  },
  async findUser(id) {
    return toAdminUser(userById(Number(id)));
  },
  async setUserStatus(id, status) {
    userById(id).status = status;
  },

  async listReports({ status, limit, offset }) {
    const list = reports._all().filter((r) => !status || r.status === status).sort((a, b) => b.id - a.id);
    const result = page(list, limit, offset);
    return { rows: result.rows.map(toAdminReport), total: result.total };
  },
  async findReport(id) {
    return toAdminReport(reports._all().find((r) => r.id === Number(id)));
  },
  async closeReport(id, status, adminId) {
    const row = reports._all().find((r) => r.id === id);
    if (!row || row.status !== 'open') return false;
    Object.assign(row, { status, resolvedBy: adminId, resolvedAt: new Date() });
    return true;
  },
};
