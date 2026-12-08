// Admin dashboard rules (design doc D18; shapes and errors in docs/handoff-frontend.md "Admin").
// Every route using this is behind requireAuth + requireAdmin.
const admin = require('../repositories/admin.repository');
const { normalize } = require('../moderation');
const notifier = require('./notifier');
const AppError = require('../utils/AppError');

const isDuplicate = (err) => err.code === 'ER_DUP_ENTRY';

// ---------------------------------------------------------------- stats

function getStats() {
  return admin.getStats();
}

// ---------------------------------------------------------------- categories

function listCategories() {
  return admin.listCategories();
}

async function findCategoryOr404(id) {
  const category = await admin.findCategory(id);
  if (!category) throw AppError.notFound('Category not found');
  return category;
}

async function createCategory(name) {
  try {
    return await admin.findCategory(await admin.createCategory(name));
  } catch (err) {
    if (isDuplicate(err)) throw AppError.conflict('A category with this name already exists');
    throw err;
  }
}

async function renameCategory(id, name) {
  await findCategoryOr404(id);
  try {
    await admin.renameCategory(id, name);
  } catch (err) {
    if (isDuplicate(err)) throw AppError.conflict('A category with this name already exists');
    throw err;
  }
  return admin.findCategory(id);
}

async function deleteCategory(id) {
  const category = await findCategoryOr404(id);
  if (category.skillCount > 0) {
    throw AppError.conflict(`This category has ${category.skillCount} skill(s); move or delete them first`);
  }
  await admin.deleteCategory(id);
}

// ---------------------------------------------------------------- skills

function listSkills({ status, q, categoryId }, { limit, offset }) {
  return admin.listSkills({ status, qNormalized: q ? normalize(q) : '', categoryId, limit, offset });
}

async function findSkillOr404(id) {
  const skill = await admin.findSkill(id);
  if (!skill) throw AppError.notFound('Skill not found');
  return skill;
}

/** Cleans a typed name; 422 if nothing meaningful is left after normalization. */
function cleanName(raw) {
  const name = raw.replace(/\s+/g, ' ').trim();
  const nameNormalized = normalize(name);
  if (!nameNormalized) throw AppError.validation([{ field: 'name', message: 'Skill name must contain letters or digits' }]);
  return { name, nameNormalized };
}

async function assertCategoryExists(categoryId) {
  if (categoryId && !(await admin.findCategory(categoryId))) {
    throw AppError.validation([{ field: 'categoryId', message: 'Category not found' }]);
  }
}

/** Admin-made skills are approved immediately (no moderation needed). */
async function createSkill(adminId, { name: rawName, categoryId }) {
  const { name, nameNormalized } = cleanName(rawName);
  await assertCategoryExists(categoryId);
  try {
    return await admin.findSkill(await admin.createSkill({ name, nameNormalized, categoryId, adminId }));
  } catch (err) {
    if (isDuplicate(err)) throw AppError.conflict('This skill already exists (search for it in the list)');
    throw err;
  }
}

/**
 * Rename, move to another category, or review (approve / reject) a skill.
 * Approving clears the rejection reason; rejecting requires one (the validator checks that).
 */
async function updateSkill(adminId, id, { name, categoryId, status, rejectionReason }) {
  const skill = await findSkillOr404(id);
  const changes = {};

  if (name !== undefined) Object.assign(changes, cleanName(name));

  if (categoryId !== undefined) {
    await assertCategoryExists(categoryId);
    changes.categoryId = categoryId; // null removes the category
  }

  if (status !== undefined) {
    Object.assign(changes, { status, moderationSource: 'admin', reviewedBy: adminId });
    changes.rejectionReason = status === 'rejected' ? rejectionReason : null;
  } else if (rejectionReason !== undefined) {
    if (skill.status !== 'rejected') {
      throw AppError.validation([{ field: 'rejectionReason', message: 'Only a rejected skill has a rejection reason' }]);
    }
    changes.rejectionReason = rejectionReason;
  }

  try {
    await admin.updateSkill(id, changes);
  } catch (err) {
    if (isDuplicate(err)) throw AppError.conflict('Another skill already has this name');
    throw err;
  }
  return admin.findSkill(id);
}

async function deleteSkill(id) {
  await findSkillOr404(id);
  if (await admin.isSkillInUse(id)) {
    throw AppError.conflict('This skill is used by users or swaps; reject it instead of deleting it');
  }
  await admin.deleteSkill(id);
}

// ---------------------------------------------------------------- users

function listUsers({ q, status }, { limit, offset }) {
  return admin.listUsers({ q, status, limit, offset });
}

/** Suspend or re-activate a user. Admins can't change themselves or other admins. */
async function setUserStatus(adminId, id, status) {
  const target = await admin.findUser(id);
  if (!target) throw AppError.notFound('User not found');
  if (target.id === adminId) throw AppError.forbidden('You cannot change your own account status');
  if (target.role === 'admin') throw AppError.forbidden('You cannot change another admin');

  await admin.setUserStatus(id, status);
  // REST requests are refused from the next one on (requireAuth re-reads the user);
  // open chat sockets are closed right away.
  if (status === 'suspended') notifier.disconnectUser(id);
  return admin.findUser(id);
}

// ---------------------------------------------------------------- reports

function listReports({ status }, { limit, offset }) {
  return admin.listReports({ status, limit, offset });
}

async function closeReport(adminId, id, status) {
  const report = await admin.findReport(id);
  if (!report) throw AppError.notFound('Report not found');
  if (!(await admin.closeReport(id, status, adminId))) {
    throw AppError.conflict(`This report is already ${report.status === 'open' ? 'closed' : report.status}`);
  }
  return admin.findReport(id);
}

module.exports = {
  getStats,
  listCategories,
  createCategory,
  renameCategory,
  deleteCategory,
  listSkills,
  createSkill,
  updateSkill,
  deleteSkill,
  listUsers,
  setUserStatus,
  listReports,
  closeReport,
};
