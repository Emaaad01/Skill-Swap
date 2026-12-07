const profileService = require('../services/profile.service');

const PROFILE_FIELDS = ['name', 'bio', 'city', 'learningMode'];

// GET /api/me — the logged-in user, including private fields (email). requireAuth already loaded it.
function getMe(req, res) {
  res.json({ data: req.user });
}

// PATCH /api/me — only the fields present in the body are changed.
async function updateMe(req, res) {
  const body = req.body ?? {}; // Express 5 leaves req.body undefined when nothing was sent
  const fields = {};
  for (const key of PROFILE_FIELDS) {
    if (body[key] !== undefined) fields[key] = body[key];
  }
  const user = await profileService.updateProfile(req.user.id, fields);
  res.json({ data: user });
}

// PATCH /api/me/password
async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  await profileService.changePassword(req.user.id, { currentPassword, newPassword });
  res.status(204).end();
}

// PUT /api/me/avatar (multipart, field "avatar"); the upload middleware already checked the file.
async function uploadAvatar(req, res) {
  const avatarUrl = await profileService.setAvatar(req.user.id, req.file.buffer);
  res.json({ data: { avatarUrl } });
}

// DELETE /api/me/avatar
async function deleteAvatar(req, res) {
  await profileService.removeAvatar(req.user.id);
  res.status(204).end();
}

module.exports = { getMe, updateMe, changePassword, uploadAvatar, deleteAvatar };
