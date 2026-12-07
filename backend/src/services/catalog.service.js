// Public catalog: categories and approved skills (autocomplete).
const categories = require('../repositories/category.repository');
const skills = require('../repositories/skill.repository');
const { normalize } = require('../moderation');

const AUTOCOMPLETE_LIMIT = 20;

function listCategories() {
  return categories.findAll();
}

/** Only approved skills; pending/rejected ones never show up here. */
function searchSkills({ q, categoryId }) {
  return skills.searchApproved({
    qNormalized: q ? normalize(q) : '',
    categoryId,
    limit: AUTOCOMPLETE_LIMIT,
  });
}

module.exports = { listCategories, searchSkills };
