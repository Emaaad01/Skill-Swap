// SQL for the categories table.
const { pool } = require('../config/db');

async function findAll() {
  const [rows] = await pool.query('SELECT id, name FROM categories ORDER BY name');
  return rows.map((row) => ({ id: row.id, name: row.name }));
}

async function findById(id) {
  const [rows] = await pool.query('SELECT id, name FROM categories WHERE id = ?', [id]);
  return rows[0] ? { id: rows[0].id, name: rows[0].name } : null;
}

module.exports = { findAll, findById };
