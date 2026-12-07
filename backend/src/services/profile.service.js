// Business rules for the logged-in user's own profile: update fields, change password, avatar.
const bcrypt = require('bcryptjs');
const users = require('../repositories/user.repository');
const imageStorage = require('./imageStorage');
const { moderate } = require('../moderation');
const AppError = require('../utils/AppError');
const { BCRYPT_COST } = require('./auth.service');

/**
 * PATCH /me. `fields` holds only what the client sent (already validated and trimmed).
 * An empty bio or city clears it (stored as NULL).
 * Bio moderation (design doc 9.4): "block" → 422 and nothing is saved; "review" or an AI failure
 * → saved anyway (fail-open), abuse is then handled by reports.
 */
async function updateProfile(userId, fields) {
  const changes = { ...fields };
  for (const key of ['bio', 'city']) {
    if (changes[key] === '') changes[key] = null;
  }

  if (changes.bio) {
    const result = await moderate(changes.bio, 'bio');
    if (result.verdict === 'block') throw AppError.contentRejected('bio', result.reason);
  }

  await users.updateProfile(userId, changes);
  return users.findById(userId);
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const currentHash = await users.findPasswordHashById(userId);
  const ok = currentHash && (await bcrypt.compare(currentPassword, currentHash));
  if (!ok) {
    // 422, not 401: the user IS logged in; a 401 would make the frontend think the session ended.
    throw AppError.validation([{ field: 'currentPassword', message: 'Current password is incorrect' }]);
  }
  await users.updatePasswordHash(userId, await bcrypt.hash(newPassword, BCRYPT_COST));
}

/** Uploads the new avatar, saves it, then deletes the old one. Returns the new URL. */
async function setAvatar(userId, buffer) {
  const previousPublicId = await users.findAvatarPublicId(userId);
  const uploaded = await imageStorage.uploadAvatar(buffer);

  try {
    await users.setAvatar(userId, uploaded);
  } catch (err) {
    // Don't leave an orphan image in Cloudinary if saving to the DB failed.
    await imageStorage.deleteImage(uploaded.publicId);
    throw err;
  }

  if (previousPublicId) await imageStorage.deleteImage(previousPublicId);
  return uploaded.url;
}

async function removeAvatar(userId) {
  const publicId = await users.findAvatarPublicId(userId);
  await users.setAvatar(userId, { url: null, publicId: null });
  if (publicId) await imageStorage.deleteImage(publicId);
}

module.exports = { updateProfile, changePassword, setAvatar, removeAvatar };
