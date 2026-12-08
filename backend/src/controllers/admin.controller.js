const { matchedData } = require('express-validator');
const adminService = require('../services/admin.service');
const { toPage, listBody } = require('../utils/pagination');

const input = (req, locations) => matchedData(req, { locations });

/** Runs a paginated service call and sends the list envelope. */
async function sendList(res, { page, limit }, load) {
  const pagination = toPage({ page, limit });
  const { rows, total } = await load(pagination);
  res.json(listBody(rows, pagination, total));
}

// GET /api/admin/stats
async function stats(req, res) {
  res.json({ data: await adminService.getStats() });
}

// --- categories
async function listCategories(req, res) {
  res.json({ data: await adminService.listCategories() });
}

async function createCategory(req, res) {
  const { name } = input(req, ['body']);
  res.status(201).json({ data: await adminService.createCategory(name) });
}

async function renameCategory(req, res) {
  const { id, name } = input(req, ['params', 'body']);
  res.json({ data: await adminService.renameCategory(id, name) });
}

async function deleteCategory(req, res) {
  const { id } = input(req, ['params']);
  await adminService.deleteCategory(id);
  res.status(204).end();
}

// --- skills
async function listSkills(req, res) {
  const { status, q, categoryId, page, limit } = input(req, ['query']);
  await sendList(res, { page, limit }, (p) => adminService.listSkills({ status, q, categoryId }, p));
}

async function createSkill(req, res) {
  const { name, categoryId } = input(req, ['body']);
  res.status(201).json({ data: await adminService.createSkill(req.user.id, { name, categoryId }) });
}

async function updateSkill(req, res) {
  const { id, name, categoryId, status, rejectionReason } = input(req, ['params', 'body']);
  res.json({ data: await adminService.updateSkill(req.user.id, id, { name, categoryId, status, rejectionReason }) });
}

async function deleteSkill(req, res) {
  const { id } = input(req, ['params']);
  await adminService.deleteSkill(id);
  res.status(204).end();
}

// --- users
async function listUsers(req, res) {
  const { q, status, page, limit } = input(req, ['query']);
  await sendList(res, { page, limit }, (p) => adminService.listUsers({ q, status }, p));
}

async function setUserStatus(req, res) {
  const { id, status } = input(req, ['params', 'body']);
  res.json({ data: await adminService.setUserStatus(req.user.id, id, status) });
}

// --- reports
async function listReports(req, res) {
  const { status, page, limit } = input(req, ['query']);
  await sendList(res, { page, limit }, (p) => adminService.listReports({ status }, p));
}

async function closeReport(req, res) {
  const { id, status } = input(req, ['params', 'body']);
  res.json({ data: await adminService.closeReport(req.user.id, id, status) });
}

module.exports = {
  stats,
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
