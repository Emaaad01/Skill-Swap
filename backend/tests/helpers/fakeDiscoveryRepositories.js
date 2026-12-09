// In-memory versions of match.repository and search.repository. They implement the SAME rules as
// the SQL (approved skills only, active users only, never yourself, same ordering), so the tests
// describe the expected behaviour. Once MySQL + schema.sql exist, the same tests should run
// against the real repositories to check the SQL.
const users = require('./fakeUserRepository');
const { db } = require('./fakeSkillRepositories');

function approvedSkill(skillId) {
  const skill = db.skills.find((s) => s.id === skillId);
  return skill && skill.status === 'approved' ? skill : null;
}

/** The user's listings of one type, only for approved skills. */
function listings(userId, type) {
  return db.userSkills.filter((us) => us.userId === userId && us.type === type && approvedSkill(us.skillId));
}

const byName = (a, b) => a.name.localeCompare(b.name);

function userCard(u) {
  return {
    id: u.id,
    name: u.name,
    avatarUrl: u.avatarUrl,
    city: u.city,
    learningMode: u.learningMode,
    ratingAvg: u.ratingAvg,
    ratingCount: u.ratingCount,
  };
}

function allMatches(userId) {
  const myWants = new Set(listings(userId, 'want').map((us) => us.skillId));
  const myOffers = new Set(listings(userId, 'offer').map((us) => us.skillId));

  return users
    ._all()
    .filter((u) => u.id !== userId && u.status === 'active')
    .map((u) => {
      const theyTeachMe = listings(u.id, 'offer')
        .filter((us) => myWants.has(us.skillId))
        .map((us) => ({ skillId: us.skillId, name: approvedSkill(us.skillId).name, level: us.level }))
        .sort(byName);
      const iTeachThem = listings(u.id, 'want')
        .filter((us) => myOffers.has(us.skillId))
        .map((us) => ({ skillId: us.skillId, name: approvedSkill(us.skillId).name }))
        .sort(byName);
      return { ...userCard(u), theyTeachMe, iTeachThem, score: theyTeachMe.length + iTeachThem.length };
    })
    .filter((m) => m.theyTeachMe.length > 0 && m.iTeachThem.length > 0)
    .sort((a, b) => b.score - a.score || b.ratingAvg - a.ratingAvg || a.id - b.id);
}

const matchRepository = {
  async findMutualMatches(userId, { limit, offset }) {
    return allMatches(userId).slice(offset, offset + limit);
  },
  async countMutualMatches(userId) {
    return allMatches(userId).length;
  },
};

const searchRepository = {
  async searchUsersBySkill({ words = [], categoryId, city, mode, level, sort, limit, offset, excludeUserId }) {
    const categoryName = (skill) => (db.categories.find((c) => c.id === skill.categoryId)?.name || '').toLowerCase();
    const all = users._all();
    const rows = db.userSkills
      .filter((us) => us.type === 'offer')
      .map((us) => ({ us, skill: approvedSkill(us.skillId), user: all.find((u) => u.id === us.userId) }))
      .filter(({ skill, user }) => skill && user && user.status === 'active')
      .filter(({ user }) => !excludeUserId || user.id !== excludeUserId)
      .filter(({ skill, user }) =>
        words.every((w) => skill.nameNormalized.includes(w) || categoryName(skill).includes(w) || user.name.toLowerCase().includes(w)),
      )
      .filter(({ skill }) => !categoryId || skill.categoryId === categoryId)
      .filter(({ user }) => !city || (user.city || '').toLowerCase() === city.toLowerCase())
      .filter(({ user }) => {
        if (mode === 'online' || mode === 'in_person') return [mode, 'both'].includes(user.learningMode);
        if (mode === 'both') return user.learningMode === 'both';
        return true;
      })
      .filter(({ us }) => !level || us.level === level)
      .sort((a, b) =>
        sort === 'newest'
          ? b.us.createdAt - a.us.createdAt || b.us.id - a.us.id
          : b.user.ratingAvg - a.user.ratingAvg || b.user.ratingCount - a.user.ratingCount || b.us.id - a.us.id,
      );

    return {
      rows: rows.slice(offset, offset + limit).map(({ us, skill, user }) => ({
        ...userCard(user),
        skill: {
          id: skill.id,
          name: skill.name,
          level: us.level,
          category: db.categories.find((c) => c.id === skill.categoryId) ? { id: skill.categoryId, name: db.categories.find((c) => c.id === skill.categoryId).name } : null,
        },
        wants: listings(user.id, 'want')
          .map((w) => ({ id: w.skillId, name: approvedSkill(w.skillId).name }))
          .sort(byName),
      })),
      total: rows.length,
    };
  },
};

module.exports = { matchRepository, searchRepository };
