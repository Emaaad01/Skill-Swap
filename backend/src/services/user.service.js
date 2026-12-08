// Public profiles (design doc 10.2 "Public"): what other logged-in users may see about someone.
// Never the email, role or status; only APPROVED skills (pending ones stay private to the owner).
const users = require('../repositories/user.repository');
const userSkills = require('../repositories/userSkill.repository');
const ratings = require('../repositories/rating.repository');
const AppError = require('../utils/AppError');

/** Same user-skill shape as GET /api/me/skills (docs/handoff-frontend.md §4.4). */
function publicSkill(us) {
  return {
    id: us.id,
    type: us.type,
    level: us.level,
    description: us.description,
    skill: {
      id: us.skill.id,
      name: us.skill.name,
      status: us.skill.status,
      rejectionReason: us.skill.rejectionReason,
      category: us.skill.category,
    },
  };
}

/** Suspended users are hidden like deleted ones. */
async function findVisibleUser(userId) {
  const user = await users.findById(userId);
  if (!user || user.status !== 'active') throw AppError.notFound('User not found');
  return user;
}

async function getPublicProfile(userId) {
  const user = await findVisibleUser(userId);
  const approved = (await userSkills.listByUser(userId)).filter((us) => us.skill.status === 'approved');

  return {
    id: user.id,
    name: user.name,
    bio: user.bio,
    city: user.city,
    learningMode: user.learningMode,
    avatarUrl: user.avatarUrl,
    ratingAvg: user.ratingAvg,
    ratingCount: user.ratingCount,
    createdAt: user.createdAt,
    offers: approved.filter((us) => us.type === 'offer').map(publicSkill),
    wants: approved.filter((us) => us.type === 'want').map(publicSkill),
  };
}

/** Ratings the user received, newest first. */
async function listUserRatings(userId, { limit, offset }) {
  await findVisibleUser(userId);
  return ratings.listForUser({ rateeId: userId, limit, offset });
}

module.exports = { getPublicProfile, listUserRatings };
