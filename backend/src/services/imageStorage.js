// Image hosting (Cloudinary). We never write files to disk: Render's disk is wiped on restart,
// so the uploaded file stays in memory (multer) and is streamed straight to Cloudinary.
const { cloudinary, isConfigured } = require('../config/cloudinary');
const AppError = require('../utils/AppError');

const AVATAR_FOLDER = 'skill-swap/avatars';

function isAvailable() {
  return isConfigured;
}

/** Uploads an avatar (cropped to 256×256) and returns { url, publicId }. */
function uploadAvatar(buffer) {
  if (!isConfigured) return Promise.reject(AppError.serviceUnavailable('Image upload is not configured'));

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: AVATAR_FOLDER,
        resource_type: 'image',
        transformation: [{ width: 256, height: 256, crop: 'fill' }],
      },
      (err, result) => {
        if (err) {
          console.error('[cloudinary] upload failed:', err.message || err);
          return reject(AppError.serviceUnavailable('Image upload failed, please try again'));
        }
        resolve({ url: result.secure_url, publicId: result.public_id });
      },
    );
    stream.end(buffer);
  });
}

/** Best effort: a failed delete only leaves an unused image behind, so never fail the request. */
async function deleteImage(publicId) {
  if (!isConfigured || !publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (err) {
    console.warn(`[cloudinary] could not delete ${publicId}:`, err.message || err);
  }
}

module.exports = { isAvailable, uploadAvatar, deleteImage };
