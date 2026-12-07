// The logged-in user's offered / wanted skills, including the moderation of custom skill names
// (flowchart in design doc section 9).
const skills = require('../repositories/skill.repository');
const categories = require('../repositories/category.repository');
const userSkills = require('../repositories/userSkill.repository');
const { moderate, normalize } = require('../moderation');
const AppError = require('../utils/AppError');

const STATUS_BY_VERDICT = { allow: 'approved', block: 'rejected', review: 'pending' };

async function listMySkills(userId) {
  const all = await userSkills.listByUser(userId);
  return {
    offers: all.filter((us) => us.type === 'offer'),
    wants: all.filter((us) => us.type === 'want'),
  };
}

/** A skill already in the catalog: rejected → 422, approved or pending → usable. */
function useExisting(skill) {
  if (skill.status === 'rejected') {
    throw AppError.skillRejected(skill.rejectionReason || 'هذه المهارة غير مسموحة على المنصة');
  }
  return skill;
}

/**
 * Finds a skill by its typed name, or creates it after moderation. Each normalized name is
 * moderated only once: later users get the stored decision (that's the "moderation cache").
 */
async function resolveSkillByName({ skillName, categoryId, userId }) {
  const name = skillName.replace(/\s+/g, ' ').trim();
  const nameNormalized = normalize(name);
  if (!nameNormalized) {
    throw AppError.validation([{ field: 'skillName', message: 'Skill name must contain letters or digits' }]);
  }

  const existing = await skills.findByNormalizedName(nameNormalized);
  if (existing) return useExisting(existing);

  if (categoryId && !(await categories.findById(categoryId))) {
    throw AppError.validation([{ field: 'categoryId', message: 'Category not found' }]);
  }

  const result = await moderate(name, 'skill');
  const status = STATUS_BY_VERDICT[result.verdict];

  let id;
  try {
    id = await skills.create({
      name,
      nameNormalized,
      categoryId,
      status,
      moderationSource: result.source, // null = nobody decided yet (pending for admin review)
      rejectionReason: result.reason,
      createdBy: userId,
    });
  } catch (err) {
    // Another user added the same name a moment ago: use their row.
    if (err.code === 'ER_DUP_ENTRY') return useExisting(await skills.findByNormalizedName(nameNormalized));
    throw err;
  }

  if (status === 'rejected') throw AppError.skillRejected(result.reason);
  return skills.findById(id);
}

async function resolveSkill({ skillId, skillName, categoryId, userId }) {
  if (skillId) {
    const skill = await skills.findById(skillId);
    // Picking by id is for catalog (approved) skills; new names go through skillName.
    if (!skill || skill.status !== 'approved') throw AppError.notFound('Skill not found');
    return skill;
  }
  return resolveSkillByName({ skillName, categoryId, userId });
}

async function addMySkill(userId, { type, skillId, skillName, categoryId, level, description }) {
  const skill = await resolveSkill({ skillId, skillName, categoryId, userId });

  const listedAs = await userSkills.findTypes(userId, skill.id);
  if (listedAs.includes(type)) {
    throw AppError.conflict(`You already listed this skill as ${type === 'offer' ? 'an offer' : 'a want'}`);
  }
  if (listedAs.length > 0) {
    throw AppError.conflict('You cannot offer and want the same skill');
  }

  let id;
  try {
    id = await userSkills.create({
      userId,
      skillId: skill.id,
      type,
      level: type === 'offer' ? level : null, // level only describes skills you teach
      description: description || null,
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw AppError.conflict('You already listed this skill');
    throw err;
  }
  return userSkills.findById(id);
}

/** Only the owner may touch their user-skill; for anyone else it doesn't exist (404). */
async function findOwn(userId, id) {
  const userSkill = await userSkills.findById(id);
  if (!userSkill || userSkill.userId !== userId) throw AppError.notFound('Skill not found in your list');
  return userSkill;
}

async function updateMySkill(userId, id, { level, description }) {
  const userSkill = await findOwn(userId, id);
  const changes = {};

  if (level !== undefined) {
    if (userSkill.type === 'want') {
      throw AppError.validation([{ field: 'level', message: 'Level only applies to skills you offer' }]);
    }
    changes.level = level;
  }
  if (description !== undefined) changes.description = description || null;

  await userSkills.update(id, changes);
  return userSkills.findById(id);
}

async function removeMySkill(userId, id) {
  await findOwn(userId, id);
  await userSkills.remove(id);
}

module.exports = { listMySkills, addMySkill, updateMySkill, removeMySkill };
