// Finding people: search by skill, and mutual matches.
const search = require('../repositories/search.repository');
const matches = require('../repositories/match.repository');
const { normalize } = require('../moderation');

/**
 * Users who offer a skill matching the filters. The searcher never appears in their own results.
 * @returns {Promise<{ rows: Array, total: number }>}
 */
function searchUsers(userId, { q, categoryId, city, mode, level, sort = 'rating' }, { limit, offset }) {
  return search.searchUsersBySkill({
    q: q ? normalize(q) : '', // same normalization as skills.name_normalized
    categoryId,
    city: city || undefined,
    mode,
    level,
    sort,
    limit,
    offset,
    excludeUserId: userId,
  });
}

/** Mutual matches for the user, best first. @returns {Promise<{ rows: Array, total: number }>} */
async function getMatches(userId, { limit, offset }) {
  const [rows, total] = await Promise.all([
    matches.findMutualMatches(userId, { limit, offset }),
    matches.countMutualMatches(userId),
  ]);
  return { rows, total };
}

module.exports = { searchUsers, getMatches };
