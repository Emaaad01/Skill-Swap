const { matchedData } = require('express-validator');
const mySkillsService = require('../services/mySkills.service');

// GET /api/me/skills → { offers: [...], wants: [...] } (including pending skills)
async function list(req, res) {
  res.json({ data: await mySkillsService.listMySkills(req.user.id) });
}

// POST /api/me/skills
async function add(req, res) {
  const { type, skillId, skillName, categoryId, level, description } = matchedData(req, { locations: ['body'] });
  const userSkill = await mySkillsService.addMySkill(req.user.id, {
    type,
    skillId,
    skillName,
    categoryId,
    level,
    description,
  });
  res.status(201).json({ data: userSkill });
}

// PATCH /api/me/skills/:id
async function update(req, res) {
  const { id, level, description } = matchedData(req, { locations: ['params', 'body'] });
  res.json({ data: await mySkillsService.updateMySkill(req.user.id, id, { level, description }) });
}

// DELETE /api/me/skills/:id
async function remove(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  await mySkillsService.removeMySkill(req.user.id, id);
  res.status(204).end();
}

module.exports = { list, add, update, remove };
