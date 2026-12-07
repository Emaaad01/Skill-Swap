const authService = require('../services/auth.service');
const { setAuthCookie, clearAuthCookie } = require('../utils/authToken');

// POST /api/auth/register
async function register(req, res) {
  const { name, email, password } = req.body;
  const user = await authService.register({ name, email, password });
  setAuthCookie(res, user);
  res.status(201).json({ data: user });
}

// POST /api/auth/login
async function login(req, res) {
  const { email, password } = req.body;
  const user = await authService.login({ email, password });
  setAuthCookie(res, user);
  res.json({ data: user });
}

// POST /api/auth/logout
function logout(req, res) {
  clearAuthCookie(res);
  res.status(204).end();
}

module.exports = { register, login, logout };
