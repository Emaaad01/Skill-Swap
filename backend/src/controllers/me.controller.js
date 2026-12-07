// GET /api/me — the logged-in user, including private fields (email). requireAuth already loaded it.
function getMe(req, res) {
  res.json({ data: req.user });
}

module.exports = { getMe };
