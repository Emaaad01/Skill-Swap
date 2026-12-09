// Finding people: search by skill, and mutual matches.
const search = require('../repositories/search.repository');
const matches = require('../repositories/match.repository');
const { normalize } = require('../moderation');

const MAX_WORDS = 5;

/**
 * Users who offer a skill matching the filters. The searcher's own offers are included and marked
 * isMine: true, so you can see your listing as others see it (the page disables "Request" on it;
 * the swap service refuses a request to yourself anyway).
 * The search text is split into words; every word must appear in the skill name, its category
 * or the person's name ("guitar amman" does not need to be one exact phrase).
 * @returns {Promise<{ rows: Array, total: number }>}
 */
async function searchUsers(userId, { q, categoryId, city, mode, level, sort = 'rating' }, { limit, offset }) {
  const words = q ? normalize(q).split(' ').filter(Boolean).slice(0, MAX_WORDS) : [];
  const { rows, total } = await search.searchUsersBySkill({
    words, // same normalization as skills.name_normalized
    categoryId,
    city: city || undefined,
    mode,
    level,
    sort,
    limit,
    offset,
  });
  return { rows: rows.map((row) => ({ ...row, isMine: row.id === userId })), total };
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
