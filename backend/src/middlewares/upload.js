// Avatar upload: multipart field "avatar", jpeg/png/webp, at most 2 MB, kept in memory.
// Sets req.file.buffer for the controller. All failures become envelope errors.
const multer = require('multer');
const AppError = require('../utils/AppError');
const imageStorage = require('../services/imageStorage');

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const TYPE_ERROR = 'Avatar must be a JPEG, PNG or WebP image';

const avatarMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AVATAR_BYTES, files: 1, parts: 5 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_TYPES.has(file.mimetype)) return cb(null, true);
    cb(AppError.validation([{ field: 'avatar', message: TYPE_ERROR }]));
  },
}).single('avatar');

/**
 * The Content-Type the browser sends can be faked, so also check the file's first bytes
 * ("magic numbers") to be sure it really is one of the allowed image formats.
 */
function looksLikeAllowedImage(buffer) {
  if (buffer.length < 12) return false;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  return isJpeg || isPng || isWebp;
}

function uploadAvatar(req, res, next) {
  // Check first, so we don't read a 2 MB upload only to say "not configured".
  if (!imageStorage.isAvailable()) {
    return next(AppError.serviceUnavailable('Image upload is not configured'));
  }

  avatarMulter(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(413, 'FILE_TOO_LARGE', 'Avatar must be 2 MB or smaller'));
      }
      return next(AppError.badRequest(`Upload error: ${err.message}`));
    }
    if (err) return next(err);

    if (!req.file) {
      return next(AppError.validation([{ field: 'avatar', message: 'Choose an image file to upload' }]));
    }
    if (!looksLikeAllowedImage(req.file.buffer)) {
      return next(AppError.validation([{ field: 'avatar', message: TYPE_ERROR }]));
    }
    next();
  });
}

module.exports = { uploadAvatar, MAX_AVATAR_BYTES };
